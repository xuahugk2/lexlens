import { rmSync } from 'node:fs';
import { DocumentsRepository } from '../documents/documents.repository';
import { SearchIndexService } from '../search/search-index.service';
import { StorageService } from '../storage/storage.service';
import { seedDocument } from '../test-support/seed';
import { TestApp, client, createTestApp } from '../test-support/test-app';
import { IndexingService } from './indexing.service';

const DOCS = [
  [
    'Điều 1. Tội giết người\nNgười nào giết người thì bị phạt tù từ bảy năm đến mười lăm năm.\nĐiều 2. Tội cố ý gây thương tích\nNgười nào cố ý gây thương tích cho người khác thì bị phạt.\nĐiều 3. Tội trộm cắp\nNgười nào trộm cắp tài sản của người khác thì bị phạt cải tạo.',
  ],
  [
    'Điều 1. Phạm vi\nNghị định này quy định về xử phạt vi phạm hành chính trong lĩnh vực giao thông.\nĐiều 2. Đối tượng\nTổ chức, cá nhân vi phạm bị xử phạt theo quy định.\nĐiều 3. Hiệu lực\nNghị định này có hiệu lực kể từ ngày ký ban hành.',
  ],
  [
    'Điều 1. Mục đích\nQuy chế này quản lý tài sản công của đơn vị một cách chặt chẽ và minh bạch.\nĐiều 2. Phạm vi\nÁp dụng cho mọi cán bộ trong cơ quan nhà nước các cấp.\nĐiều 3. Trách nhiệm\nThủ trưởng đơn vị chịu trách nhiệm tổ chức thực hiện quy chế.',
  ],
];
const QUERIES = ['giet nguoi', 'xư phat', '"tài sản"', 'dieu 2', 'trach nhiem don vi'];

describe('POST /api/index/rebuild', () => {
  let t: TestApp;
  let ids: number[];
  const settle = async () => {
    await t.app.get(IndexingService).idle();
    await t.app.get(SearchIndexService).whenReady();
  };
  // unit ids are new database rows after a rebuild; everything a person sees must be the same
  const withoutUnitIds = (body: unknown): unknown =>
    JSON.parse(JSON.stringify(body), (k, v: unknown) => (k === 'unitId' ? undefined : v));
  const searchAll = async () =>
    Promise.all(
      QUERIES.map(async (q) =>
        withoutUnitIds((await client(t.app).get('/api/search').query({ q })).body),
      ),
    );

  beforeEach(async () => {
    t = await createTestApp();
    ids = [];
    for (const d of DOCS)
      ids.push(await seedDocument(t.app, d, { typeId: ids.length === 1 ? 2 : 1 }));
    ids.forEach((id) => t.app.get(IndexingService).enqueue(id));
    await settle();
  });
  afterEach(() => t.app.close());

  it('leaves search results unchanged', async () => {
    const before = await searchAll();
    const res = await client(t.app).post('/api/index/rebuild').expect(202);
    expect(res.body.rebuilding).toBe(true);
    await settle();
    expect(await searchAll()).toEqual(before);
    expect((await client(t.app).get('/api/index/status').expect(200)).body).toEqual({
      pending: 0,
      rebuilding: false,
    });
  });

  it('reports rebuilding and pending while it runs, and answers searches meanwhile', async () => {
    await client(t.app).post('/api/index/rebuild').expect(202);
    const mid = await client(t.app).get('/api/index/status').expect(200);
    expect(mid.body.rebuilding).toBe(true);
    expect(mid.body.pending).toBeGreaterThan(0);
    const found = await client(t.app).get('/api/search').query({ q: 'giet nguoi' }).expect(200);
    expect(found.body.total).toBeGreaterThan(0);
    await settle();
  });

  it('refuses a second rebuild and a rescan while one is running', async () => {
    await client(t.app).post('/api/index/rebuild').expect(202);
    const second = await client(t.app).post('/api/index/rebuild').expect(409);
    expect(second.body.code).toBe('INDEX_BUSY');
    const rescan = await client(t.app).post('/api/documents/rescan').expect(409);
    expect(rescan.body.code).toBe('INDEX_BUSY');
    await settle();
    await client(t.app).post('/api/index/rebuild').expect(202);
    await settle();
  });

  it('replaces units written by an older parser', async () => {
    const repo = t.app.get(DocumentsRepository);
    repo.replaceSections(ids[0], [
      {
        kind: 'article',
        label: 'Điều 99',
        heading: 'cũ',
        pageStart: 1,
        pageEnd: 1,
        ordinal: 0,
        text: 'văn bản cũ zzzold',
      },
    ]);
    await client(t.app).post('/api/index/rebuild').expect(202);
    await settle();
    expect(repo.sectionsOf(ids[0]).map((s) => s.label)).not.toContain('Điều 99');
    const found = await client(t.app).get('/api/search').query({ q: 'zzzold' }).expect(200);
    expect(found.body.items).toEqual([]);
  });

  it('finishes when a file is missing, which ends failed', async () => {
    const row = t.app.get(DocumentsRepository).findById(ids[1])!;
    rmSync(t.app.get(StorageService).resolve(row.file_path));
    await client(t.app).post('/api/index/rebuild').expect(202);
    await settle();
    const status = await client(t.app).get('/api/index/status').expect(200);
    expect(status.body).toEqual({ pending: 0, rebuilding: false });
    const doc = await client(t.app).get(`/api/documents/${ids[1]}`).expect(200);
    expect(doc.body.indexStatus).toBe('failed');
    const other = await client(t.app).get(`/api/documents/${ids[0]}`).expect(200);
    expect(other.body.indexStatus).toBe('done');
  });

  it('completes at once with no documents', async () => {
    const empty = await createTestApp();
    try {
      const res = await client(empty.app).post('/api/index/rebuild').expect(202);
      expect(res.body.pending).toBe(0);
      const status = await client(empty.app).get('/api/index/status').expect(200);
      expect(status.body.rebuilding).toBe(false);
    } finally {
      await empty.app.close();
    }
  });
});
