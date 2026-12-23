import { Global, Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { DocumentsController } from './documents.controller';
import { DocumentsRepository } from './documents.repository';
import { DocumentsService } from './documents.service';
import { RescanService } from './rescan.service';
import { StrayFilesService } from './stray-files.service';
import { RevealService } from './reveal.service';
import { UnitsController } from './units.controller';
import { SuggestionService } from './suggestion.service';

@Global()
@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        storage: memoryStorage(),
        limits: { fileSize: config.maxUploadBytes, files: 1 },
      }),
    }),
  ],
  controllers: [DocumentsController, UnitsController],
  providers: [
    DocumentsRepository,
    DocumentsService,
    RevealService,
    SuggestionService,
    RescanService,
    StrayFilesService,
  ],
  exports: [DocumentsRepository, DocumentsService],
})
export class DocumentsModule {}
