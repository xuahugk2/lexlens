import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';
import type { DeleteStrayRequest } from '@shared/contracts';

export class DeleteStrayDto implements DeleteStrayRequest {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  paths!: string[];
}
