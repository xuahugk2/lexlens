import { describe, expect, it } from 'vitest';
import { mapPdfError } from './map-error';

describe('mapPdfError', () => {
  it('maps pdf.js MissingPDFException and a 404 to missing', () => {
    expect(mapPdfError({ name: 'MissingPDFException' }).reason).toBe('missing');
    expect(mapPdfError({ status: 404 }).reason).toBe('missing');
  });
  it('maps PasswordException to password and anything else to corrupt', () => {
    expect(mapPdfError({ name: 'PasswordException' }).reason).toBe('password');
    expect(mapPdfError({ name: 'InvalidPDFException' }).reason).toBe('corrupt');
    expect(mapPdfError(new Error('x')).reason).toBe('corrupt');
    expect(mapPdfError(undefined).reason).toBe('corrupt');
  });
});
