import { AppError } from '../common/app-error';

export interface UploadedPdf {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

const PDF_MAGIC = Buffer.from('%PDF-');

/** Shared by upload and suggestion: extension, MIME type and `%PDF-` magic bytes. */
export function assertPdfUpload(file: UploadedPdf | undefined): asserts file is UploadedPdf {
  if (!file) {
    throw new AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [
      { field: 'file', message: 'A PDF file is required.' },
    ]);
  }
  const looksLikePdf =
    /\.pdf$/i.test(file.originalname) &&
    file.mimetype === 'application/pdf' &&
    file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
  if (!looksLikePdf) throw new AppError(415, 'NOT_A_PDF', 'The file is not a PDF.');
}
