import { Controller, Get, Inject } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@shared/contracts';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { findRepoRoot } from '../config/find-repo-root';
import { SearchIndexService } from '../search/search-index.service';

function readAppVersion(): string {
  try {
    const root = findRepoRoot(__dirname);
    return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly version = readAppVersion();

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly searchIndex: SearchIndexService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Server status' })
  get(): HealthResponse {
    return {
      status: 'ok',
      indexReady: this.searchIndex.ready,
      maxUploadBytes: this.config.maxUploadBytes,
      version: this.version,
    };
  }
}
