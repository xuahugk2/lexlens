import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findRepoRoot } from '../config/find-repo-root';

/** Real (or stand-in) PDFs the user keeps in test-data/. They are never committed. */
export function realPdfPaths(): { penal?: string; procedure?: string } {
  const dir = join(findRepoRoot(__dirname), 'test-data');
  const penal = join(dir, 'bo-luat-hinh-su.pdf');
  const procedure = join(dir, 'bo-luat-to-tung-hinh-su.pdf');
  return {
    ...(existsSync(penal) ? { penal } : {}),
    ...(existsSync(procedure) ? { procedure } : {}),
  };
}
