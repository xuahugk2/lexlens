import { DynamicModule, Module } from '@nestjs/common';
import { AppConfig } from './config/app-config';
import { BackupModule } from './backup/backup.module';
import { DatabaseModule } from './database/database.module';
import { DocumentsModule } from './documents/documents.module';
import { IndexingModule } from './indexing/indexing.module';
import { SearchModule } from './search/search.module';
import { StorageModule } from './storage/storage.module';
import { HealthModule } from './health/health.module';
import { ConfigModule } from './config/config.module';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        DatabaseModule,
        StorageModule,
        DocumentsModule,
        IndexingModule,
        SearchModule,
        HealthModule,
        BackupModule,
      ],
    };
  }
}
