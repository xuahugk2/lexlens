import { describe, expect, it } from 'vitest';
import { ApiRequestError, duplicateId, fieldErrors } from './api-error';

describe('api-error helpers', () => {
  it('ignore errors that are not ApiRequestError', () => {
    expect(fieldErrors(new Error('x'))).toEqual({});
    expect(duplicateId('nope')).toBeNull();
  });
  it('read duplicate details only for the two duplicate codes', () => {
    const dupNumber = new ApiRequestError({
      status: 409,
      code: 'DUPLICATE_NUMBER',
      message: 'm',
      details: { existingDocumentId: 9 },
    });
    expect(duplicateId(dupNumber)).toBe(9);
    const other = new ApiRequestError({ status: 409, code: 'INDEX_BUSY', message: 'm' });
    expect(duplicateId(other)).toBeNull();
  });
});
