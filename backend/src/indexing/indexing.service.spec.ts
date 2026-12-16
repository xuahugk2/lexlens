import type { INestApplication } from '@nestjs/common';
import { DocumentsRepository } from '../documents/documents.repository';
import { buildPdf } from '../test-support/pdf-builder';
import { seedDocument } from '../test-support/seed';
import { client, createTestApp } from '../test-support/test-app';
import { IndexingService } from './indexing.service';

const ARTICLES = [
  'QUỐC HỘI\nCăn cứ Hiến pháp\nBan hành Bộ luật thử nghiệm với nội dung đủ dài để vượt ngưỡng văn bản.',
  'Điều 1. Phạm vi điều chỉnh\nBộ luật này quy định về phạm vi điều chỉnh của văn bản thử nghiệm.',
  'Điều 2. Nhiệm vụ\nNhiệm vụ của Bộ luật là bảo vệ quyền con người và quyền công dân.\nĐiều 3. Hiệu lực\nBộ luật có hiệu lực kể từ ngày ban hành.',
  'tiếp tục nội dung của điều ba trên trang bốn để thử Điều nằm trên nhiều trang.',
];

describe('IndexingService', () => {
  let app: INestApplication;
  let repo: DocumentsRepository;
  let indexing: IndexingService;
  beforeEach(async () => {
    app = (await createTestApp()).app;
    repo = app.get(DocumentsRepository);
    indexing = app.get(IndexingService);
  });
  afterEach(() => app.close());

  it('indexes a PDF into sections', async () => {
    const id = await seedDocument(app, ARTICLES);
    indexing.enqueue(id);
    await indexing.idle();
    const doc = repo.findById(id)!;
    expect(doc.index_status).toBe('done');
    expect(doc.page_count).toBe(4);
    const sections = repo.sectionsOf(id);
    expect(sections.map((s) => [s.kind, s.label, s.ordinal])).toEqual([
      ['preamble', '', 1],
      ['article', 'Điều 1', 2],
      ['article', 'Điều 2', 3],
      ['article', 'Điều 3', 4],
    ]);
    const art3 = sections[3];
    expect([art3.page_start, art3.page_end]).toEqual([3, 4]);
    expect(sections[1].heading).toBe('Phạm vi điều chỉnh');
  });

  it('marks a PDF without text as need_ocr', async () => {
    const id = await seedDocument(app, ['', '']);
    indexing.enqueue(id);
    await indexing.idle();
    const doc = repo.findById(id)!;
    expect(doc.index_status).toBe('need_ocr');
    expect(doc.page_count).toBe(2);
    expect(repo.sectionsOf(id)).toHaveLength(0);
  });

  it('marks a corrupt, a protected and a missing file as failed with a reason', async () => {
    const corrupt = await seedDocument(app, Buffer.from('%PDF-1.4 garbage'));
    const locked = await seedDocument(app, await buildPdf(['x'], { password: 'pw' }));
    const missing = await seedDocument(app, ['x'], { filePath: 'luat/not-there.pdf' });
    [corrupt, locked, missing].forEach((id) => indexing.enqueue(id));
    await indexing.idle();
    expect(repo.findById(corrupt)).toMatchObject({
      index_status: 'failed',
      index_error: 'The PDF is corrupt and cannot be read.',
    });
    expect(repo.findById(locked)).toMatchObject({
      index_status: 'failed',
      index_error: 'The PDF is password-protected.',
    });
    expect(repo.findById(missing)).toMatchObject({
      index_status: 'failed',
      index_error: 'The PDF file is missing from storage.',
    });
  });

  it('counts pending documents until the queue is idle', async () => {
    const id = await seedDocument(app, ARTICLES);
    indexing.enqueue(id);
    expect(indexing.status().pending).toBe(1);
    await indexing.idle();
    expect(indexing.status().pending).toBe(0);
  });

  it('cancelling a queued job leaves the document pending with no sections', async () => {
    const a = await seedDocument(app, ARTICLES);
    const b = await seedDocument(app, ARTICLES);
    indexing.enqueue(a);
    indexing.enqueue(b);
    indexing.cancel(b);
    await indexing.idle();
    expect(repo.findById(a)!.index_status).toBe('done');
    expect(repo.findById(b)!.index_status).toBe('pending');
    expect(repo.sectionsOf(b)).toHaveLength(0);
  });

  it('cancelling the running job discards its result', async () => {
    const id = await seedDocument(app, ARTICLES);
    indexing.enqueue(id);
    indexing.cancel(id);
    await indexing.idle();
    expect(repo.sectionsOf(id)).toHaveLength(0);
    expect(repo.findById(id)!.index_status).toBe('pending');
  });

  it('survives a document deleted while its job runs', async () => {
    const id = await seedDocument(app, ARTICLES);
    indexing.enqueue(id);
    repo.delete(id);
    await expect(indexing.idle()).resolves.toBeUndefined();
  });

  it('GET /api/index/status returns exactly pending and rebuilding', async () => {
    const res = await client(app).get('/api/index/status').expect(200);
    expect(res.body).toEqual({ pending: 0, rebuilding: false });
  });
});

describe('IndexingService startup recovery', () => {
  it('re-queues pending documents in a fresh app on the same data folder', async () => {
    const first = await createTestApp();
    const id = await seedDocument(first.app, ARTICLES);
    await first.app.close();
    const second = await createTestApp({
      dataDir: first.config.dataDir,
      storageDir: first.config.storageDir,
    });
    try {
      await second.app.get(IndexingService).idle();
      expect(second.app.get(DocumentsRepository).findById(id)!.index_status).toBe('done');
    } finally {
      await second.app.close();
    }
  });
});
