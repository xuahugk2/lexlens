import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import type { EffectiveStatus, SearchParams, SearchScope, SortOrder } from '@shared/contracts';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SearchParamsDto implements SearchParams {
  @IsOptional() @IsString() @MaxLength(500) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() typeId?: number;
  @IsOptional() @IsString() @MaxLength(200) issuingBody?: string;
  @IsOptional() @Matches(ISO_DATE) issuedFrom?: string;
  @IsOptional() @Matches(ISO_DATE) issuedTo?: string;
  @IsOptional() @IsIn(['upcoming', 'in_force']) status?: EffectiveStatus;
  @IsOptional() @IsIn(['relevance', 'issued_desc']) sort?: SortOrder;
  @IsOptional() @IsIn(['all', 'titles']) scope?: SearchScope;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}
