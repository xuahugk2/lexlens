import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApi } from '../test-support/fake-api';
import { api, fileUrl, uploadDocument } from './api';
import { ApiRequestError, duplicateId, fieldErrors } from './api-error';

afterEach(() => vi.unstubAllGlobals());

const input = {
  typeId: 1,
  docNumber: '100/2015/QH13',
  issuedDate: '2015-11-27',
  issuingBody: 'Quốc hội',
  summary: 'Bộ luật Hình sự',
};

describe('api()', () => {
  it('fills path params', async () => {
    const fake = fakeApi({ 'GET /api/documents/:id': { json: { id: 7 } } });
    await api('GET /api/documents/:id', { params: { id: 7 } });
    expect(fake.calls[0].url.pathname).toBe('/api/documents/7');
  });

  it('serialises the query and drops empty values', async () => {
    const fake = fakeApi({ 'GET /api/search': { json: { items: [] } } });
    await api('GET /api/search', { query: { q: 'giet nguoi', typeId: 2, issuingBody: '' } });
    expect(fake.calls[0].url.search).toBe('?q=giet+nguoi&typeId=2');
  });

  it('sends a JSON body for PATCH', async () => {
    const fake = fakeApi({ 'PATCH /api/documents/:id': { json: { id: 7 } } });
    await api('PATCH /api/documents/:id', { params: { id: 7 }, body: { summary: 'x' } });
    const { init, body } = fake.calls[0];
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(body).toEqual({ summary: 'x' });
  });

  it('resolves undefined on 204', async () => {
    fakeApi({ 'DELETE /api/documents/:id': { status: 204 } });
    await expect(api('DELETE /api/documents/:id', { params: { id: 7 } })).resolves.toBeUndefined();
  });

  it('rejects with the API error code and details', async () => {
    fakeApi({
      'POST /api/documents/:id/reveal': {
        status: 409,
        json: {
          statusCode: 409,
          error: 'Conflict',
          code: 'DUPLICATE_FILE',
          message: 'dup',
          details: { existingDocumentId: 3 },
        },
      },
    });
    const err = await api('POST /api/documents/:id/reveal', { params: { id: 1 } }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.code).toBe('DUPLICATE_FILE');
    expect(err.status).toBe(409);
    expect(err.network).toBe(false);
    expect(duplicateId(err)).toBe(3);
  });

  it('maps validation details to one message per field', async () => {
    fakeApi({
      'PATCH /api/documents/:id': {
        status: 400,
        json: {
          statusCode: 400,
          error: 'Bad Request',
          code: 'VALIDATION_FAILED',
          message: 'Some fields are invalid.',
          details: [
            { field: 'docNumber', message: 'docNumber should not be empty' },
            { field: 'docNumber', message: 'too long' },
            { field: 'summary', message: 'summary should not be empty' },
          ],
        },
      },
    });
    const err = await api('PATCH /api/documents/:id', { params: { id: 1 }, body: {} }).catch(
      (e) => e,
    );
    expect(fieldErrors(err)).toEqual({
      docNumber: 'docNumber should not be empty',
      summary: 'summary should not be empty',
    });
    expect(duplicateId(err)).toBeNull();
  });

  it('turns a dropped connection into a network error', async () => {
    fakeApi({ 'GET /api/health': { networkError: true } });
    const err = await api('GET /api/health', {}).catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.network).toBe(true);
    expect(err.message).toBe('Cannot reach the server. Check that LexLens is running.');
  });

  it('treats a non-JSON error page as a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>bad gateway</html>', { status: 502 })),
    );
    const err = await api('GET /api/health', {}).catch((e) => e);
    expect(err.network).toBe(true);
  });
});

describe('uploadDocument()', () => {
  it('posts multipart fields without a manual content type and omits empty optionals', async () => {
    const fake = fakeApi({ 'POST /api/documents': { status: 201, json: { id: 1 } } });
    const file = new File(['%PDF-1.4'], 'a.pdf', { type: 'application/pdf' });
    await uploadDocument({ ...input, signer: '', effectiveDate: null }, file);
    const { init, body } = fake.calls[0];
    expect(new Headers(init.headers).get('Content-Type')).toBeNull();
    const form = body as FormData;
    expect(form.get('typeId')).toBe('1');
    expect(form.get('docNumber')).toBe('100/2015/QH13');
    expect(form.get('file')).toBeInstanceOf(File);
    expect(form.has('signer')).toBe(false);
    expect(form.has('effectiveDate')).toBe(false);
  });

  it('rejects with the API error code', async () => {
    fakeApi({
      'POST /api/documents': {
        status: 415,
        json: { statusCode: 415, error: 'Unsupported Media Type', code: 'NOT_A_PDF', message: 'x' },
      },
    });
    const err = await uploadDocument(input, new File(['x'], 'a.pdf')).catch((e) => e);
    expect(err.code).toBe('NOT_A_PDF');
  });
});

describe('fileUrl()', () => {
  it('points at the streaming endpoint', () => {
    expect(fileUrl(5)).toBe('/api/documents/5/file');
  });
});
