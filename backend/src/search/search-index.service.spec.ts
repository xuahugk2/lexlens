import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../config/app-config';
import { DocumentsRepository } from '../documents/documents.repository';
import { HealthController } from '../health/health.controller';
import { IndexingService } from '../indexing/indexing.service';
import { seedDocument } from '../test-support/seed';
import { client, createTestApp } from '../test-support/test-app';
import { SearchIndexService } from './search-index.service';

const BODY = [
  'QUỐC HỘI\nCăn cứ Hiến pháp nước Cộng hòa\nBan hành Bộ luật thử nghiệm với phần mở đầu đủ dài.',
  'Điều 1. Tội giết người\nNgười nào giết người thì bị phạt tù theo quy định của Bộ luật này.',
  'Điều 2. Nhiệm vụ\nNhiệm vụ của Bộ luật là bảo vệ quyền con người.\nĐiều 3. Hiệu lực\nBộ luật có hiệu lực kể từ ngày ban hành.',
];

async function indexed(app: INestApplication, over = {}) {
  const id = await seedDocument(app, BODY, over);
  app.get(IndexingService).enqueue(id);
  await app.get(IndexingService).idle();
  return id;
}

describe('SearchIndexService', () => {
  let app: INestApplication;
  let index: SearchIndexService;
  beforeEach(async () => {
    app = (await createTestApp()).app;
    index = app.get(SearchIndexService);
    await index.whenReady();
  });
  afterEach(() => app.close());

  it('finds a unit by accent-insensitive words, all required', async () => {
    const id = await indexed(app);
    const hits = index.searchTerms(['giet', 'nguoi']);
    const unit = hits.find((h) => h.sectionId !== undefined && h.fields.has('text'));
    expect(unit?.documentId).toBe(id);
    expect(index.searchTerms(['giet', 'khongcoodau'])).toEqual([]);
  });

  it('matches "dieu" against units starting with Điều', async () => {
    await indexed(app);
    const units = index.searchTerms(['dieu']).filter((h) => h.fields.has('text'));
    expect(units.length).toBeGreaterThanOrEqual(3);
  });

  it('reports a metadata-only match with only the metadata field', async () => {
    const id = await indexed(app, { summary: 'Quy định logistics đặc biệt' });
    const hits = index.searchTerms(['logistics']);
    expect(hits.length).toBeGreaterThan(1);
    for (const h of hits) {
      expect(h.documentId).toBe(id);
      expect([...h.fields]).toEqual(['summary']);
    }
    expect(hits.some((h) => h.sectionId === undefined)).toBe(true);
  });

  it('can mix a metadata word and a content word', async () => {
    await indexed(app, { summary: 'Quy định logistics đặc biệt' });
    const hits = index.searchTerms(['logistics', 'giet']);
    expect(hits.some((h) => h.fields.has('text') && h.fields.has('summary'))).toBe(true);
  });

  it('removeDocument makes a document unfindable', async () => {
    const id = await indexed(app);
    index.removeDocument(id);
    expect(index.searchTerms(['giet'])).toEqual([]);
    expect(index.searchTerms(['dieu'])).toEqual([]);
  });

  it('addDocument picks up changed metadata and forgets the old', async () => {
    const id = await indexed(app, { docNumber: '11/2026/QH16' });
    expect(index.searchTerms(['11', '2026']).length).toBeGreaterThan(0);
    app.get(DocumentsRepository).update(id, { docNumber: '99/2027/NĐ-CP' });
    index.addDocument(id);
    expect(index.searchTerms(['99', '2027']).length).toBeGreaterThan(0);
    expect(index.searchTerms(['11', '2026'])).toEqual([]);
  });

  it('indexes a document without sections by its metadata only', async () => {
    const id = await seedDocument(app, ['', ''], { summary: 'Văn bản quét ảnh' });
    index.addDocument(id);
    const hits = index.searchTerms(['quet', 'anh']);
    expect(hits).toHaveLength(1);
    expect(hits[0].sectionId).toBeUndefined();
  });

  it('is rebuilt from SQLite by a fresh app on the same data folder', async () => {
    const first = await createTestApp();
    const id = await indexed(first.app);
    await first.app.close();
    const second = await createTestApp({
      dataDir: first.config.dataDir,
      storageDir: first.config.storageDir,
    });
    try {
      const idx = second.app.get(SearchIndexService);
      await idx.whenReady();
      expect(idx.searchTerms(['giet', 'nguoi']).some((h) => h.documentId === id)).toBe(true);
    } finally {
      await second.app.close();
    }
  });

  it('health reports indexReady true once built', async () => {
    const res = await client(app).get('/api/health').expect(200);
    expect(res.body.indexReady).toBe(true);
  });
});

describe('SearchIndexService readiness', () => {
  it('builds asynchronously: not ready right after bootstrap, ready after whenReady', async () => {
    const service = new SearchIndexService(
      { allDocuments: () => [] } as unknown as DocumentsRepository,
      { setIndexedListener: () => undefined } as unknown as IndexingService,
    );
    service.onApplicationBootstrap();
    expect(service.ready).toBe(false);
    await service.whenReady();
    expect(service.ready).toBe(true);
  });

  it('the health controller exposes the flag', async () => {
    const mod = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: APP_CONFIG, useValue: { maxUploadBytes: 5 } },
        { provide: SearchIndexService, useValue: { ready: false } },
      ],
    }).compile();
    expect(mod.get(HealthController).get()).toEqual({
      status: 'ok',
      indexReady: false,
      maxUploadBytes: 5,
      version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
    });
  });
});
