import type {
  ApiEndpoints,
  ApiError,
  DocumentDto,
  DocumentInput,
  SuggestionResponse,
} from '@shared/contracts';
import { ApiRequestError } from './api-error';

/** Endpoints that are not plain JSON: streamed PDF and the two multipart uploads. */
type SpecialEndpoint =
  'GET /api/documents/:id/file' | 'POST /api/documents' | 'POST /api/documents/suggestion';
export type JsonEndpoint = Exclude<keyof ApiEndpoints, SpecialEndpoint>;

type Spec<K extends JsonEndpoint> = ApiEndpoints[K];
type Part<K extends JsonEndpoint, Name extends string, Optional extends boolean = false> =
  Spec<K> extends Record<Name, infer V>
    ? Optional extends true
      ? { [N in Name]?: V }
      : { [N in Name]: V }
    : unknown;

export type RequestOptions<K extends JsonEndpoint> = Part<K, 'params'> &
  Part<K, 'query', true> &
  Part<K, 'body'>;
export type ResponseOf<K extends JsonEndpoint> = Spec<K>['response'];

type ArgsOf<K extends JsonEndpoint> =
  Record<string, never> extends RequestOptions<K>
    ? [options?: RequestOptions<K>]
    : [options: RequestOptions<K>];

function buildUrl(
  path: string,
  params?: Record<string, unknown>,
  query?: Record<string, unknown>,
): string {
  let url = path.replace(/:([A-Za-z]+)/g, (_, name: string) =>
    encodeURIComponent(String(params?.[name])),
  );
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v === undefined || v === null || v === '') continue;
    search.set(k, String(v));
  }
  const qs = search.toString();
  if (qs) url += `?${qs}`;
  return url;
}

async function send<T>(url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw ApiRequestError.networkError();
  }
  if (res.status === 204) return undefined as T;
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    // an HTML error page or an empty body: not our API talking
    throw ApiRequestError.networkError();
  }
  if (!res.ok) {
    const e = json as Partial<ApiError>;
    throw new ApiRequestError({
      status: res.status,
      message: e.message ?? res.statusText,
      code: e.code,
      details: e.details,
    });
  }
  return json as T;
}

/** A typed JSON call. The key, params, query, body and response all come from ApiEndpoints. */
export function api<K extends JsonEndpoint>(key: K, ...args: ArgsOf<K>): Promise<ResponseOf<K>> {
  const [method, path] = key.split(' ');
  const options = (args[0] ?? {}) as {
    params?: Record<string, unknown>;
    query?: Record<string, unknown>;
    body?: unknown;
  };
  const init: RequestInit = { method };
  if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
    init.headers = { 'Content-Type': 'application/json' };
  }
  return send<ResponseOf<K>>(buildUrl(path, options.params, options.query), init);
}

/** The one multipart call. Empty optional fields are left out; the server reads them as null. */
export function uploadDocument(input: DocumentInput, file: File): Promise<DocumentDto> {
  const form = new FormData();
  form.set('typeId', String(input.typeId));
  form.set('docNumber', input.docNumber);
  form.set('issuedDate', input.issuedDate);
  form.set('issuingBody', input.issuingBody);
  form.set('summary', input.summary);
  if (input.effectiveDate) form.set('effectiveDate', input.effectiveDate);
  if (input.signer) form.set('signer', input.signer);
  form.set('file', file);
  return send<DocumentDto>('/api/documents', { method: 'POST', body: form });
}

/** Asks the server to read the first page of a PDF the user just picked. Nothing is stored. */
export function suggestForFile(file: File): Promise<SuggestionResponse> {
  const form = new FormData();
  form.set('file', file);
  return send<SuggestionResponse>('/api/documents/suggestion', { method: 'POST', body: form });
}

export function fileUrl(id: number): string {
  return `/api/documents/${id}/file`;
}
