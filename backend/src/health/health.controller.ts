import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@shared/contracts';
import { APP_CONFIG, AppConfig } from '../config/app-config';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  @ApiOperation({ summary: 'Server status' })
  get(): HealthResponse {
    // indexReady is a constant until Phase 1b adds the search index.
    return { status: 'ok', indexReady: true, maxUploadBytes: this.config.maxUploadBytes };
  }
}
