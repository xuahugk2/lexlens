import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app';
import { AppConfig, loadConfig } from '../config/app-config';
import { findRepoRoot } from '../config/find-repo-root';

export interface TestApp {
  app: INestApplication;
  config: AppConfig;
}

/** Builds a full app on fresh temporary data and storage folders. */
export async function createTestApp(overrides: Partial<AppConfig> = {}): Promise<TestApp> {
  const base = mkdtempSync(join(tmpdir(), 'lexlens-test-'));
  const config: AppConfig = {
    ...loadConfig(
      { DATA_DIR: join(base, 'data'), STORAGE_DIR: join(base, 'storage') },
      findRepoRoot(__dirname),
    ),
    // tests never pick up the developer's real frontend build
    frontendDist: join(base, 'no-frontend'),
    ...overrides,
  };
  const app = await createApp(config);
  await app.init();
  return { app, config };
}

/** A supertest agent that sends the Host header the local-only protection expects. */
export function client(app: INestApplication, port = 3000) {
  return request.agent(app.getHttpServer()).set('Host', `localhost:${port}`);
}
