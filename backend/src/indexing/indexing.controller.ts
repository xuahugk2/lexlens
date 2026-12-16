import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { IndexStatusResponse } from '@shared/contracts';
import { IndexingService } from './indexing.service';

@ApiTags('index')
@Controller('index')
export class IndexingController {
  constructor(private readonly indexing: IndexingService) {}

  @Get('status')
  status(): IndexStatusResponse {
    return this.indexing.status();
  }
}
