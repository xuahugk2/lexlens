import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@shared/contracts';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { SearchIndexService } from '../search/search-index.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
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
    };
  }
}
