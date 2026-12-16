import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { UpdateDocumentRequest } from '@shared/contracts';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) => {
  const v = typeof value === 'string' ? value.trim() : value;
  return v === '' ? null : v;
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const REAL_DATE = { strict: true, strictSeparator: true } as const;
const provided = (_: unknown, value: unknown) => value !== undefined;

/** Any subset of the document metadata; a field that is present must be valid. */
export class UpdateDocumentDto implements UpdateDocumentRequest {
  @ValidateIf((o: UpdateDocumentDto) => provided(o, o.typeId))
  @Type(() => Number)
  @IsInt()
  typeId?: number;
  @ValidateIf((o: UpdateDocumentDto) => provided(o, o.docNumber))
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  docNumber?: string;
  @ValidateIf((o: UpdateDocumentDto) => provided(o, o.issuedDate))
  @Matches(ISO_DATE, { message: 'issuedDate must be a date in YYYY-MM-DD format' })
  @IsISO8601(REAL_DATE, { message: 'issuedDate must be a real calendar date' })
  issuedDate?: string;
  @Transform(emptyToNull)
  @IsOptional()
  @Matches(ISO_DATE, { message: 'effectiveDate must be a date in YYYY-MM-DD format' })
  @IsISO8601(REAL_DATE, { message: 'effectiveDate must be a real calendar date' })
  effectiveDate?: string | null;
  @ValidateIf((o: UpdateDocumentDto) => provided(o, o.issuingBody))
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  issuingBody?: string;
  @Transform(emptyToNull) @IsOptional() @IsString() @MaxLength(200) signer?: string | null;
  @ValidateIf((o: UpdateDocumentDto) => provided(o, o.summary))
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  summary?: string;
}
