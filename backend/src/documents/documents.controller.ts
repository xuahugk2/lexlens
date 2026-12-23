import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { pipeline } from 'node:stream';
import { createReadStream } from 'node:fs';
import type {
  DocumentDto,
  MetadataSuggestion,
  DeleteStrayResponse,
  RescanResponse,
  SuggestionResponse,
} from '@shared/contracts';
import { ParseIdPipe } from '../common/parse-id.pipe';
import { parseByteRange } from './byte-range';
import { DocumentInputDto } from './dto/document-input.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { DocumentsService } from './documents.service';
import type { UploadedPdf } from './pdf-upload';
import { DeleteStrayDto } from './dto/delete-stray.dto';
import { RescanService } from './rescan.service';
import { StrayFilesService } from './stray-files.service';
import { RevealService } from './reveal.service';
import { SuggestionService } from './suggestion.service';

/** ASCII fallback plus the UTF-8 name, because header values cannot hold letters like "ậ". */
function contentDisposition(fileName: string): string {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

@ApiTags('documents')
@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly reveal: RevealService,
    private readonly suggestions: SuggestionService,
    private readonly rescanService: RescanService,
    private readonly strays: StrayFilesService,
  ) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  create(
    @Body() body: DocumentInputDto,
    @UploadedFile() file: UploadedPdf | undefined,
  ): Promise<DocumentDto> {
    return this.documents.create(body, file);
  }

  @Post('rescan')
  @HttpCode(200)
  rescan(): Promise<RescanResponse> {
    return this.rescanService.run();
  }

  @Post('rescan/delete')
  @HttpCode(200)
  deleteStrays(@Body() body: DeleteStrayDto): Promise<DeleteStrayResponse> {
    return this.strays.delete(body.paths);
  }

  @Post('suggestion')
  @HttpCode(200)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  suggestion(@UploadedFile() file: UploadedPdf | undefined): Promise<SuggestionResponse> {
    return this.suggestions.forUpload(file);
  }

  // declared before ':id' so the word is not read as an id
  @Get('needs-metadata')
  needsMetadata(): DocumentDto[] {
    return this.documents.needingMetadata();
  }

  @Get(':id/metadata-suggestion')
  metadataSuggestion(@Param('id', new ParseIdPipe()) id: number): Promise<MetadataSuggestion> {
    return this.suggestions.forDocument(id);
  }

  @Get(':id')
  get(@Param('id', new ParseIdPipe()) id: number): DocumentDto {
    return this.documents.get(id);
  }

  @Patch(':id')
  update(
    @Param('id', new ParseIdPipe()) id: number,
    @Body() body: UpdateDocumentDto,
  ): Promise<DocumentDto> {
    return this.documents.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', new ParseIdPipe()) id: number): Promise<void> {
    return this.documents.remove(id);
  }

  @Post(':id/reveal')
  @HttpCode(204)
  revealInExplorer(@Param('id', new ParseIdPipe()) id: number): Promise<void> {
    return this.reveal.reveal(id);
  }

  @Get(':id/file')
  async file(
    @Param('id', new ParseIdPipe()) id: number,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const info = await this.documents.fileInfo(id);
    const parsed = parseByteRange(range, info.size);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', contentDisposition(info.fileName));
    res.setHeader('Accept-Ranges', 'bytes');
    if (parsed === 'unsatisfiable') {
      res.status(416).setHeader('Content-Range', `bytes */${info.size}`);
      res.end();
      return;
    }
    const start = parsed?.start ?? 0;
    const end = parsed?.end ?? info.size - 1;
    if (parsed) {
      res.status(206).setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
    }
    res.setHeader('Content-Length', String(end - start + 1));
    const stream = createReadStream(info.path, { start, end });
    // pipeline destroys the file stream when the client aborts, so no descriptor leaks
    pipeline(stream, res, () => undefined);
  }
}
