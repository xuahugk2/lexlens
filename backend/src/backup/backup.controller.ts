import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { BackupResponse } from '@shared/contracts';
import { BackupDto } from './dto/backup.dto';
import { BackupService } from './backup.service';

@ApiTags('backup')
@Controller('backup')
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Post()
  backUp(@Body() body: BackupDto): Promise<BackupResponse> {
    return this.backup.backUp(body.folder);
  }

  @Post('reveal')
  @HttpCode(204)
  reveal(): Promise<void> {
    return this.backup.revealLast();
  }
}
