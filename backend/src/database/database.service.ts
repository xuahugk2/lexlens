import { Inject, Injectable, BeforeApplicationShutdown, OnModuleInit } from '@nestjs/common';
import type { Database } from 'better-sqlite3';
import { APP_CONFIG, AppConfig, ConfigError } from '../config/app-config';
import { runMigrations } from './migration-runner';
import { openDatabase } from './open-database';

@Injectable()
export class DatabaseService implements OnModuleInit, BeforeApplicationShutdown {
  private database?: Database;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get db(): Database {
    if (!this.database) throw new Error('Database is not open yet.');
    return this.database;
  }

  onModuleInit(): void {
    let db: Database;
    try {
      db = openDatabase(this.config.dataDir);
    } catch (e) {
      throw new ConfigError(
        `Cannot open the data folder DATA_DIR "${this.config.dataDir}": ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    try {
      runMigrations(db, this.config.migrationsDir);
    } catch (e) {
      db.close();
      throw e;
    }
    this.database = db;
  }

  beforeApplicationShutdown(): void {
    this.database?.close();
  }
}
