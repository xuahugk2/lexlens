import { PdfLoadError } from './types';

/** Turns what pdf.js throws while opening a file into a reason the panel can explain. */
export function mapPdfError(err: unknown): PdfLoadError {
  const e = err as { name?: string; status?: number } | undefined;
  if (e?.name === 'MissingPDFException' || e?.status === 404) return new PdfLoadError('missing');
  if (e?.name === 'PasswordException') return new PdfLoadError('password');
  return new PdfLoadError('corrupt');
}
