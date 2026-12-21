import type { EffectiveStatus, SearchParams, SortOrder } from '@shared/contracts';

export interface PageState {
  q: string;
  typeId?: number;
  issuingBody?: string;
  /** ISO dates, YYYY-MM-DD. */
  issuedFrom?: string;
  issuedTo?: string;
  status?: EffectiveStatus;
  /** Only a non-default order is kept in the URL. */
  sort?: SortOrder;
  /** Only "Article titles" is kept in the URL (as in=titles); everything is the default. */
  scope?: 'titles';
  doc?: number;
  p?: number;
}

function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/** A real calendar date in ISO form, or undefined. */
export function isoDate(value: string | null): string | undefined {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : undefined;
}

/** Reads the page state from the query string; invalid values are ignored. */
export function parsePageState(params: URLSearchParams): PageState {
  // the API rejects more than 500 characters, so a pasted paragraph is cut here
  const state: PageState = { q: (params.get('q') ?? '').slice(0, 500) };
  const typeId = positiveInt(params.get('typeId'));
  const doc = positiveInt(params.get('doc'));
  const p = positiveInt(params.get('p'));
  if (typeId !== undefined) state.typeId = typeId;
  if (doc !== undefined) state.doc = doc;
  if (p !== undefined) state.p = p;
  const body = params.get('issuingBody')?.trim().slice(0, 200);
  const from = isoDate(params.get('issuedFrom'));
  const to = isoDate(params.get('issuedTo'));
  const status = params.get('status');
  if (body) state.issuingBody = body;
  if (from) state.issuedFrom = from;
  if (to) state.issuedTo = to;
  if (status === 'upcoming' || status === 'in_force') state.status = status;
  if (params.get('sort') === 'issued_desc') state.sort = 'issued_desc';
  if (params.get('in') === 'titles') state.scope = 'titles';
  return state;
}

export function toSearchParams(state: PageState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.typeId !== undefined) params.set('typeId', String(state.typeId));
  if (state.issuingBody) params.set('issuingBody', state.issuingBody);
  if (state.issuedFrom) params.set('issuedFrom', state.issuedFrom);
  if (state.issuedTo) params.set('issuedTo', state.issuedTo);
  if (state.status) params.set('status', state.status);
  if (state.sort === 'issued_desc') params.set('sort', 'issued_desc');
  if (state.scope === 'titles') params.set('in', 'titles');
  if (state.doc !== undefined) params.set('doc', String(state.doc));
  if (state.p !== undefined) params.set('p', String(state.p));
  return params;
}

/** The API search parameters for a page state: the viewer's doc and p are never sent. */
export function toApiSearchParams(state: PageState, page: number): SearchParams {
  const params: SearchParams = { page };
  const q = state.q.trim();
  if (q) params.q = q;
  if (state.typeId !== undefined) params.typeId = state.typeId;
  if (state.issuingBody) params.issuingBody = state.issuingBody;
  if (state.issuedFrom) params.issuedFrom = state.issuedFrom;
  if (state.issuedTo) params.issuedTo = state.issuedTo;
  if (state.status) params.status = state.status;
  if (state.sort === 'issued_desc') params.sort = state.sort;
  if (state.scope === 'titles') params.scope = 'titles';
  return params;
}

/** True when any filter (not the query or sort) narrows the list. */
export function hasFilter(state: PageState): boolean {
  return (
    state.typeId !== undefined ||
    !!state.issuingBody ||
    !!state.issuedFrom ||
    !!state.issuedTo ||
    !!state.status
  );
}
