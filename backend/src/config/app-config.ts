import { isAbsolute, join, resolve } from 'node:path';
import { findRepoRoot } from './find-repo-root';

export const BIND_HOST = '127.0.0.1';
export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  port: number;
  dataDir: string;
  storageDir: string;
  migrationsDir: string;
  maxUploadBytes: number;
  frontendDevPort: number;
  /** Folder of the built frontend; served when it contains index.html. */
  frontendDist: string;
  repoRoot: string;
}

export class ConfigError extends Error {}

export function loadConfig(env: NodeJS.ProcessEnv, repoRoot?: string): AppConfig {
  const root = repoRoot ?? findRepoRoot(__dirname);
  const problems: string[] = [];

  const int = (name: string, fallback: number, max: number): number => {
    const raw = env[name];
    if (raw === undefined || raw === '') return fallback;
    const n = Number(raw);
    if (!/^\d+$/.test(raw.trim()) || !Number.isSafeInteger(n) || n < 1 || n > max) {
      problems.push(`${name} must be an integer from 1 to ${max} (got "${raw}")`);
      return fallback;
    }
    return n;
  };
  const dir = (name: string, fallback: string): string => {
    const raw = env[name];
    const value = raw === undefined || raw === '' ? fallback : raw;
    return isAbsolute(value) ? value : resolve(root, value);
  };

  const config: AppConfig = {
    port: int('PORT', 3000, 65535),
    dataDir: dir('DATA_DIR', './data'),
    storageDir: dir('STORAGE_DIR', './storage'),
    migrationsDir: join(root, 'backend', 'migrations'),
    maxUploadBytes: int('MAX_UPLOAD_BYTES', 52428800, Number.MAX_SAFE_INTEGER),
    frontendDevPort: int('FRONTEND_DEV_PORT', 5173, 65535),
    frontendDist: join(root, 'frontend', 'dist'),
    repoRoot: root,
  };
  if (problems.length > 0) throw new ConfigError(`Invalid configuration: ${problems.join('; ')}`);
  return config;
}
