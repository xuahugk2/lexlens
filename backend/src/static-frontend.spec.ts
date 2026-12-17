import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { client, createTestApp, TestApp } from './test-support/test-app';

function fakeDist(): string {
  const dist = mkdtempSync(join(tmpdir(), 'lexlens-dist-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(
    join(dist, 'index.html'),
    '<!doctype html><title>LexLens</title><div id="root"></div>',
  );
  writeFileSync(join(dist, 'assets', 'a.js'), 'console.log(1)');
  return dist;
}

describe('serving the built frontend', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp({ frontendDist: fakeDist() });
  });
  afterAll(() => t.app.close());

  it('serves the page at /', async () => {
    const res = await client(t.app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<div id="root">');
  });

  it('serves built assets', async () => {
    const res = await client(t.app).get('/assets/a.js');
    expect(res.status).toBe(200);
    expect(res.text).toBe('console.log(1)');
  });

  it('falls back to the page for client-side URLs', async () => {
    const res = await client(t.app).get('/anything?doc=1&p=2');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<div id="root">');
  });

  it('still answers unknown API paths with a JSON error, not the page', async () => {
    const res = await client(t.app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.statusCode).toBe(404);
  });

  it('leaves the API unchanged', async () => {
    const res = await client(t.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('does not answer a non-GET to a page path with the page', async () => {
    const res = await client(t.app).post('/anything');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('<div id="root">');
  });

  it('still rejects a foreign Host on the page', async () => {
    const res = await request(t.app.getHttpServer()).get('/').set('Host', 'evil.example');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FOREIGN_ORIGIN');
  });
});

describe('without a built frontend', () => {
  it('starts and answers / with 404', async () => {
    const t = await createTestApp();
    const res = await client(t.app).get('/');
    expect(res.status).toBe(404);
    await t.app.close();
  });
});
