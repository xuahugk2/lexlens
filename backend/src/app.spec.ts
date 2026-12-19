import { INestApplication } from '@nestjs/common';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApp } from './app';
import { loadConfig } from './config/app-config';
import { findRepoRoot } from './config/find-repo-root';
import { SearchIndexService } from './search/search-index.service';
import { DatabaseService } from './database/database.service';

describe('app', () => {
  let app: INestApplication;
  const get = (path: string, host = 'localhost:3000') =>
    request(app.getHttpServer()).get(path).set('Host', host);

  beforeAll(async () => {
    const dataDir = join(mkdtempSync(join(tmpdir(), 'lexlens-app-')), 'data');
    app = await createApp(loadConfig({ DATA_DIR: dataDir }, findRepoRoot(__dirname)));
    await app.init();
    await app.get(SearchIndexService).whenReady();
  });
  afterAll(() => app.close());

  it('health answers with the contract shape', async () => {
    const res = await get('/api/health').expect(200);
    expect(res.body).toEqual({
      status: 'ok',
      indexReady: true,
      maxUploadBytes: 52428800,
      version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
    });
  });

  it('reports the version written in backend/package.json', async () => {
    const { version } = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));
    const res = await get('/api/health').expect(200);
    expect(res.body.version).toBe(version);
  });

  it.each(['127.0.0.1:3000', 'LOCALHOST:3000'])('accepts host %s', async (host) => {
    await get('/api/health', host).expect(200);
  });

  it('rejects a foreign host', async () => {
    const res = await get('/api/health', 'evil.example').expect(403);
    expect(res.body.code).toBe('FOREIGN_ORIGIN');
  });

  it('rejects the right name on the wrong port', async () => {
    await get('/api/health', 'localhost:9999').expect(403);
  });

  it('accepts the dev proxy case', async () => {
    await get('/api/health', 'localhost:5173').set('Origin', 'http://localhost:5173').expect(200);
  });

  it('rejects a foreign origin and Origin null, accepts no Origin', async () => {
    await get('/api/health').set('Origin', 'http://evil.example').expect(403);
    await get('/api/health').set('Origin', 'null').expect(403);
    await get('/api/health').expect(200);
  });

  it('swagger is reachable locally and protected remotely', async () => {
    const ok = await get('/api/docs').expect(200);
    expect(ok.text).toMatch(/<html/i);
    await get('/api/docs', 'evil.example').expect(403);
  });

  it('unknown api route returns the JSON 404', async () => {
    const res = await get('/api/nope').expect(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('sends no CORS headers', async () => {
    const res = await get('/api/health').expect(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('migrations ran at startup', () => {
    const rows = app.get(DatabaseService).db.prepare('SELECT name FROM schema_migrations').all();
    expect(rows).toHaveLength(2);
  });
});
