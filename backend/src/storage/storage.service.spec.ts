import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppConfig } from '../config/app-config';
import { StorageService } from './storage.service';

function make(): { storage: StorageService; root: string } {
  const root = mkdtempSync(join(tmpdir(), 'lexlens-storage-'));
  return { storage: new StorageService({ storageDir: root } as AppConfig), root };
}

describe('StorageService', () => {
  it('builds {folder}/{id}_{slug}.pdf', () => {
    expect(make().storage.relativePath('thong-tu', 7, '71/2026/TT-BCT')).toBe(
      'thong-tu/7_71-2026-tt-bct.pdf',
    );
  });

  it.each(['Thong Tu', '../x', '', 'a--b', '-a'])('rejects folder %j', (folder) => {
    expect(() => make().storage.relativePath(folder, 1, 'x')).toThrow();
  });

  it.each(['../outside.pdf', '/etc/passwd', 'luat/../../x'])('rejects path %j', (p) => {
    expect(() => make().storage.resolve(p)).toThrow('Path escapes the storage folder.');
  });

  it('saves into a missing folder and reads the bytes back', async () => {
    const { storage } = make();
    const data = Buffer.from([1, 2, 3, 250]);
    await storage.save('khac/1_a.pdf', data);
    expect(readFileSync(storage.resolve('khac/1_a.pdf'))).toEqual(data);
    expect(await storage.exists('khac/1_a.pdf')).toBe(true);
    expect(await storage.size('khac/1_a.pdf')).toBe(4);
  });

  it('moves a file and creates the target folder', async () => {
    const { storage } = make();
    await storage.save('luat/1_a.pdf', Buffer.from('x'));
    await storage.move('luat/1_a.pdf', 'thong-tu/1_b.pdf');
    expect(await storage.exists('luat/1_a.pdf')).toBe(false);
    expect(await storage.exists('thong-tu/1_b.pdf')).toBe(true);
  });

  it('removes a file and tolerates a missing one', async () => {
    const { storage } = make();
    await storage.save('luat/1_a.pdf', Buffer.from('x'));
    await storage.remove('luat/1_a.pdf');
    await expect(storage.remove('luat/1_a.pdf')).resolves.toBeUndefined();
    expect(await storage.exists('luat/1_a.pdf')).toBe(false);
  });
});
