import type { INestApplication } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app';
import { BIND_HOST, loadConfig } from './config/app-config';
import { findRepoRoot } from './config/find-repo-root';

/** Loads .env, validates the configuration, builds the app and listens on 127.0.0.1. */
export async function bootstrap(env: NodeJS.ProcessEnv = process.env): Promise<INestApplication> {
  const envFile = join(findRepoRoot(__dirname), '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const config = loadConfig(env);
  const app = await createApp(config);
  await app.listen(config.port, BIND_HOST);
  return app;
}
