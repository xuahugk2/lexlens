import type { INestApplication } from '@nestjs/common';
import { client, createTestApp } from '../test-support/test-app';
import { DocumentsRepository } from './documents.repository';
import { computeEffectiveStatus } from './document.mapper';

const DOCUMENT_KEYS = [
  'createdAt',
  'docNumber',
  'effectiveDate',
  'effectiveStatus',
  'id',
  'indexError',
  'indexStatus',
  'issuedDate',
  'issuingBody',
  'needsMetadata',
  'pageCount',
  'signer',
  'summary',
  'type',
];

describe('GET /api/documents/:id', () => {
  let app: INestApplication;
  let repo: DocumentsRepository;
  beforeAll(async () => {
    app = (await createTestApp()).app;
    repo = app.get(DocumentsRepository);
  });
  afterAll(() => app.close());

  const insert = (over: Partial<Parameters<DocumentsRepository['insert']>[0]> = {}) =>
    repo.insert({
      typeId: 1,
      docNumber: `N-${Math.random()}`,
      issuedDate: '2026-01-01',
      effectiveDate: null,
      issuingBody: 'Quốc hội',
      signer: null,
      summary: 'Tóm tắt',
      fileName: 'f.pdf',
      filePath: 'luat/f.pdf',
      sha256: `sha-${Math.random()}`,
      needsMetadata: false,
      ...over,
    });

  it('returns exactly the DocumentDto keys', async () => {
    const id = insert({ docNumber: '36/2026/QH16' });
    const res = await client(app).get(`/api/documents/${id}`).expect(200);
    expect(Object.keys(res.body).sort()).toEqual(DOCUMENT_KEYS);
    expect(res.body).toMatchObject({
      id,
      docNumber: '36/2026/QH16',
      indexStatus: 'pending',
      indexError: null,
      pageCount: null,
      needsMetadata: false,
      effectiveStatus: 'in_force',
    });
    expect(res.body.type).toEqual({
      id: 1,
      code: 'law',
      nameVi: 'Luật',
      nameEn: 'Law',
      color: '#8C2F39',
    });
  });

  it('reports needsMetadata as a boolean', async () => {
    const id = insert({ needsMetadata: true });
    const res = await client(app).get(`/api/documents/${id}`).expect(200);
    expect(res.body.needsMetadata).toBe(true);
  });

  it('returns 404 NOT_FOUND for an unknown id', async () => {
    const res = await client(app).get('/api/documents/999999').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('returns 400 VALIDATION_FAILED for a non-numeric id', async () => {
    const res = await client(app).get('/api/documents/abc').expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.details[0].field).toBe('id');
  });
});

describe('computeEffectiveStatus', () => {
  const today = new Date(2026, 11, 16, 12, 0, 0);
  it('is upcoming only for a later date', () => {
    expect(computeEffectiveStatus('2026-12-17', today)).toBe('upcoming');
    expect(computeEffectiveStatus('2026-12-16', today)).toBe('in_force');
    expect(computeEffectiveStatus('2026-01-01', today)).toBe('in_force');
    expect(computeEffectiveStatus(null, today)).toBe('in_force');
  });
});
