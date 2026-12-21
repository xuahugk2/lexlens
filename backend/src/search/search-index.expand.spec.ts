import type { INestApplication } from '@nestjs/common';
import { IndexingService } from '../indexing/indexing.service';
import { seedDocument } from '../test-support/seed';
import { createTestApp } from '../test-support/test-app';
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

describe('SearchIndexService expansion and groups', () => {
  let app: INestApplication;
  let index: SearchIndexService;
  beforeEach(async () => {
    app = (await createTestApp()).app;
    index = app.get(SearchIndexService);
    await index.whenReady();
  });
  afterEach(() => app.close());

  describe('expand', () => {
    it('puts the word first, then close spellings, then longer words', async () => {
      await indexed(app);
      const out = index.expand('nguoi');
      expect(out[0]).toBe('nguoi');
      // 4 to 7 letters allow one edit: "nhiem" is two edits away from nothing, but "dieu" has neighbours
      expect(index.expand('giiet')).toContain('giet');
      expect(index.expand('quyen')[0]).toBe('quyen');
    });

    it('leaves a word that is in the index alone, and corrects one that is not', async () => {
      await indexed(app);
      const other = await seedDocument(
        app,
        [
          'QUỐC HỘI\nCăn cứ Hiến pháp nước Cộng hòa\nBan hành Bộ luật thử nghiệm với phần mở đầu đủ dài.',
          'Điều 1. Tội giật tài sản\nNgười nào giật tài sản của người khác thì bị phạt tù theo quy định.',
        ],
        { docNumber: '2/2000/QH10' },
      );
      app.get(IndexingService).enqueue(other);
      await app.get(IndexingService).idle();
      // "giet" and "giat" are one letter apart and both occur: typing one must not pull in the other
      expect(index.expand('giet')).not.toContain('giat');
      expect(index.expand('giat')).not.toContain('giet');
      // a word that occurs nowhere is still corrected to the closest ones
      expect(index.expand('giiet')).toEqual(expect.arrayContaining(['giet']));
      // longer words that start with it are still offered
      expect(index.expand('hie')).toEqual(expect.arrayContaining(['hien', 'hieu']));
    });

    it('expands a prefix of 3 or more letters and caps the list at 10', async () => {
      await indexed(app);
      expect(index.expand('hie')).toEqual(expect.arrayContaining(['hien', 'hieu']));
      expect(index.expand('b').length).toBeLessThanOrEqual(10);
      for (const w of ['d', 'di', 'die', 'ph', 'ng'])
        expect(index.expand(w).length).toBeLessThanOrEqual(10);
    });

    it('does not fuzz or extend short words or words with digits', async () => {
      await indexed(app, { docNumber: '11/2026/QH' });
      expect(index.expand('xu')).toEqual(['xu']);
      expect(index.expand('2025')).toEqual(['2025']);
      expect(index.expand('202')).toEqual(['202']);
    });

    it('returns an unknown word alone', async () => {
      await indexed(app);
      expect(index.expand('zzzzzz')).toEqual(['zzzzzz']);
    });

    it('forgets the words of a removed document', async () => {
      const id = await indexed(app);
      expect(index.expand('giiet')).toContain('giet');
      index.removeDocument(id);
      expect(index.expand('giiet')).toEqual(['giiet']);
    });
  });

  describe('searchGroups', () => {
    it('requires every group in all mode and reports the matched groups', async () => {
      await indexed(app);
      const hits = index.searchGroups([['giet', 'giiet'], ['nguoi']], 'all');
      const unit = hits.find((h) => h.sectionId !== undefined && h.fields.has('text'));
      expect(unit?.matchedGroups).toEqual([0, 1]);
      expect(index.searchGroups([['giet'], ['zzzz']], 'all')).toEqual([]);
    });

    it('needs one group in any mode and says which', async () => {
      await indexed(app);
      const hits = index.searchGroups([['giet'], ['zzzz'], ['hieu']], 'any');
      const giet = hits.find((h) => h.fields.has('text') && h.matchedGroups.includes(0));
      expect(giet?.matchedGroups).toEqual([0]);
      expect(hits.some((h) => h.matchedGroups.includes(2))).toBe(true);
      expect(hits.every((h) => !h.matchedGroups.includes(1))).toBe(true);
    });

    it('answers with nothing for no groups', async () => {
      expect(index.searchGroups([], 'all')).toEqual([]);
      expect(index.searchGroups([[]], 'any')).toEqual([]);
    });
  });
});
