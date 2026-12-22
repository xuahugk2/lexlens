import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { BackupRequest } from '@shared/contracts';

/** "Copy as path" in Explorer adds quotes; people also paste spaces around a path. */
const cleanPath = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .trim()
        .replace(/^"(.*)"$/, '$1')
        .trim()
    : value;

export class BackupDto implements BackupRequest {
  @Transform(cleanPath)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  folder!: string;
}
