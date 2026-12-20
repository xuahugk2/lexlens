import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { UnitTextResponse } from '@shared/contracts';
import { AppError } from '../common/app-error';
import { ParseIdPipe } from '../common/parse-id.pipe';
import { DocumentsRepository } from './documents.repository';

@ApiTags('units')
@Controller('units')
export class UnitsController {
  constructor(private readonly repo: DocumentsRepository) {}

  @Get(':id')
  @ApiOperation({ summary: 'Full text of one Article, page or preamble, for copying' })
  get(@Param('id', ParseIdPipe) id: number): UnitTextResponse {
    const row = this.repo.sectionById(id);
    if (!row) throw new AppError(404, 'NOT_FOUND', 'Result not found.');
    return { unitId: row.id, text: row.text };
  }
}
