import { describe, expect, it } from 'vitest';
import { api } from './api';

// This file is checked by `tsc -b`: each @ts-expect-error line must really be a type error.
function neverCalled() {
  // @ts-expect-error unknown endpoint
  void api('GET /api/nope', {});
  // @ts-expect-error sort must be a SortOrder
  void api('GET /api/search', { query: { sort: 'bogus' } });
  // @ts-expect-error params.id is required
  void api('GET /api/documents/:id', {});
  // @ts-expect-error multipart endpoints use uploadDocument
  void api('POST /api/documents', { body: {} });
  // @ts-expect-error body is required for PATCH
  void api('PATCH /api/documents/:id', { params: { id: 1 } });
}

describe('api() types', () => {
  it('compiles', () => {
    expect(typeof neverCalled).toBe('function');
  });
});
