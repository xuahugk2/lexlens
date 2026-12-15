import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigError, loadConfig } from '../config/app-config';
import { findRepoRoot } from '../config/find-repo-root';
import { MigrationError, runMigrations } from './migration-runner';
import { openDatabase } from './open-database';

try {
  const envFile = join(findRepoRoot(__dirname), '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const config = loadConfig(process.env);
  const db = openDatabase(config.dataDir);
  const { applied } = runMigrations(db, config.migrationsDir);
  db.close();
  if (applied.length === 0) console.log('Database is up to date.');
  else applied.forEach((name) => console.log(name));
} catch (e) {
  if (e instanceof MigrationError || e instanceof ConfigError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
