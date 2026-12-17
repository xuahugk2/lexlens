import type { SearchParams } from '@shared/contracts';

export interface PageState {
  q: string;
  typeId?: number;
  doc?: number;
  p?: number;
}

function positiveInt(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/** Reads the page state from the query string; invalid values are ignored. */
export function parsePageState(params: URLSearchParams): PageState {
  const state: PageState = { q: params.get('q') ?? '' };
  const typeId = positiveInt(params.get('typeId'));
  const doc = positiveInt(params.get('doc'));
  const p = positiveInt(params.get('p'));
  if (typeId !== undefined) state.typeId = typeId;
  if (doc !== undefined) state.doc = doc;
  if (p !== undefined) state.p = p;
  return state;
}

export function toSearchParams(state: PageState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.typeId !== undefined) params.set('typeId', String(state.typeId));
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
  return params;
}
