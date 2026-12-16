import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import type { DocumentInput } from '@shared/contracts';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) => {
  const v = typeof value === 'string' ? value.trim() : value;
  return v === '' ? null : v;
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const REAL_DATE = { strict: true, strictSeparator: true } as const;

export class DocumentInputDto implements DocumentInput {
  @Type(() => Number) @IsInt() typeId!: number;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(100) docNumber!: string;
  @Matches(ISO_DATE, { message: 'issuedDate must be a date in YYYY-MM-DD format' })
  @IsISO8601(REAL_DATE, { message: 'issuedDate must be a real calendar date' })
  issuedDate!: string;
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(ISO_DATE, { message: 'effectiveDate must be a date in YYYY-MM-DD format' })
  @IsISO8601(REAL_DATE, { message: 'effectiveDate must be a real calendar date' })
  effectiveDate?: string | null;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(200) issuingBody!: string;
  @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(200) signer?: string | null;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(2000) summary!: string;
}
