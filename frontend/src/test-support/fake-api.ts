import { vi } from 'vitest';

export interface FakeRequest {
  method: string;
  url: URL;
  init: RequestInit;
  /** Parsed JSON body, FormData for uploads, or undefined. */
  body: unknown;
}
export interface FakeReply {
  status?: number;
  json?: unknown;
  /** Reject like a dropped connection. */
  networkError?: boolean;
}
export type FakeHandler = FakeReply | ((req: FakeRequest) => FakeReply | Promise<FakeReply>);

function matcher(pattern: string): (method: string, path: string) => boolean {
  const [pm, pp] = pattern.split(' ');
  const re = new RegExp(`^${pp.replace(/:[A-Za-z]+/g, '[^/]+')}$`);
  return (method, path) => method === pm && re.test(path);
}

/**
 * Replaces globalThis.fetch with routes keyed like "GET /api/documents/:id".
 * An unmatched request answers 404 with an ApiError body and is still recorded.
 */
export function fakeApi(routes: Record<string, FakeHandler>) {
  const calls: FakeRequest[] = [];
  const entries = Object.entries(routes).map(([key, handler]) => ({
    match: matcher(key),
    handler,
  }));
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(
      typeof input === 'string' ? input : input.toString(),
      'http://localhost:3000',
    );
    const method = (init.method ?? 'GET').toUpperCase();
    let body: unknown;
    if (typeof init.body === 'string') body = JSON.parse(init.body);
    else if (init.body instanceof FormData) body = init.body;
    const req: FakeRequest = { method, url, init, body };
    calls.push(req);
    const found = entries.find((e) => e.match(method, url.pathname));
    const reply: FakeReply = found
      ? typeof found.handler === 'function'
        ? await found.handler(req)
        : found.handler
      : {
          status: 404,
          json: {
            statusCode: 404,
            error: 'Not Found',
            code: 'NOT_FOUND',
            message: 'No such route',
          },
        };
    if (reply.networkError) throw new TypeError('Failed to fetch');
    const status = reply.status ?? 200;
    return new Response(
      status === 204 || reply.json === undefined ? null : JSON.stringify(reply.json),
      {
        status,
        headers: reply.json === undefined ? {} : { 'Content-Type': 'application/json' },
      },
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    calls,
    count: (key: string) => {
      const m = matcher(key);
      return calls.filter((c) => m(c.method, c.url.pathname)).length;
    },
  };
}
