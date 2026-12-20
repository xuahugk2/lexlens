import { DocumentsRepository } from './documents.repository';
import { IndexingService } from '../indexing/indexing.service';
import { buildPdf } from '../test-support/pdf-builder';
import { TestApp, client, createTestApp } from '../test-support/test-app';

const BODY = [
  'Điều 1. Phạm vi điều chỉnh',
  'Bộ luật này quy định về tội phạm và hình phạt trong phạm vi cả nước.',
  'Điều 2. Cơ sở của trách nhiệm hình sự',
  'Chỉ người nào phạm một tội đã được Bộ luật hình sự quy định mới phải chịu trách nhiệm hình sự.',
  'Điều 3. Nguyên tắc xử lý',
  'Mọi hành vi phạm tội phải được phát hiện kịp thời và xử lý nghiêm minh theo pháp luật.',
].join('\n');

describe('GET /api/units/:id', () => {
  let t: TestApp;
  let ids: number[];
  beforeAll(async () => {
    t = await createTestApp();
    const res = await client(t.app)
      .post('/api/documents')
      .field('typeId', '1')
      .field('docNumber', '100/2015/QH13')
      .field('issuedDate', '2015-11-27')
      .field('issuingBody', 'Quốc hội')
      .field('summary', 'Bộ luật Hình sự')
      .attach('file', await buildPdf([BODY]), { filename: 'a.pdf', contentType: 'application/pdf' })
      .expect(201);
    await t.app.get(IndexingService).idle();
    ids = t.app
      .get(DocumentsRepository)
      .sectionsOf(res.body.id)
      .map((s) => s.id);
  });
  afterAll(() => t.app.close());

  it('returns the full text of one Article, heading line included', async () => {
    const res = await client(t.app).get(`/api/units/${ids[1]}`).expect(200);
    expect(res.body.unitId).toBe(ids[1]);
    expect(res.body.text).toContain('Điều 2. Cơ sở của trách nhiệm hình sự');
    expect(res.body.text).toContain('mới phải chịu trách nhiệm hình sự.');
    expect(res.body.text).not.toContain('Điều 3.');
  });

  it('answers 404 for a unit that does not exist', async () => {
    const res = await client(t.app).get('/api/units/999999').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it.each(['0', 'abc', '-1', '1.5'])('answers 400 for the id %s', async (id) => {
    const res = await client(t.app).get(`/api/units/${id}`).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });
});
