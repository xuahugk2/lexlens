import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigError, loadConfig } from './app-config';
import { findRepoRoot } from './find-repo-root';

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'lexlens-cfg-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'lexlens' }));
  return root;
}

describe('loadConfig', () => {
  const root = makeRoot();

  it('with an empty env returns the defaults', () => {
    const c = loadConfig({}, root);
    expect(c).toMatchObject({
      port: 3000,
      dataDir: join(root, 'data'),
      storageDir: join(root, 'storage'),
      migrationsDir: join(root, 'backend', 'migrations'),
      maxUploadBytes: 52428800,
      frontendDevPort: 5173,
      repoRoot: root,
    });
  });

  it('resolves a relative DATA_DIR against the repo root and keeps an absolute one', () => {
    expect(loadConfig({ DATA_DIR: 'mydata' }, root).dataDir).toBe(join(root, 'mydata'));
    const abs = join(tmpdir(), 'abs-data');
    expect(loadConfig({ DATA_DIR: abs }, root).dataDir).toBe(abs);
  });

  it.each([
    [{ PORT: 'abc' }, 'PORT'],
    [{ PORT: '70000' }, 'PORT'],
    [{ PORT: '0' }, 'PORT'],
    [{ MAX_UPLOAD_BYTES: '0' }, 'MAX_UPLOAD_BYTES'],
    [{ FRONTEND_DEV_PORT: 'abc' }, 'FRONTEND_DEV_PORT'],
  ])('throws ConfigError naming the variable for %j', (env, name) => {
    expect(() => loadConfig(env, root)).toThrow(ConfigError);
    expect(() => loadConfig(env, root)).toThrow(name);
  });

  it('names two invalid variables in one ConfigError message', () => {
    expect(() => loadConfig({ PORT: 'abc', MAX_UPLOAD_BYTES: '-1' }, root)).toThrow(
      /PORT.*MAX_UPLOAD_BYTES|MAX_UPLOAD_BYTES.*PORT/s,
    );
  });
});

describe('findRepoRoot', () => {
  it('finds the lexlens package from a nested directory', () => {
    const root = makeRoot();
    const nested = join(root, 'a', 'b');
    mkdirSync(nested, { recursive: true });
    expect(findRepoRoot(nested)).toBe(root);
  });

  it('throws when no lexlens package exists above', () => {
    const lone = mkdtempSync(join(tmpdir(), 'lexlens-none-'));
    expect(() => findRepoRoot(lone)).toThrow();
  });
});

describe('loadConfig default repo root', () => {
  it('does not depend on the current working directory', () => {
    const cwd = process.cwd();
    const elsewhere = mkdtempSync(join(tmpdir(), 'lexlens-cwd-'));
    process.chdir(elsewhere);
    try {
      expect(loadConfig({}).repoRoot).toBe(findRepoRoot(__dirname));
    } finally {
      process.chdir(cwd);
    }
  });
});
