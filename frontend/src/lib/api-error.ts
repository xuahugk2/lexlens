import type { ApiErrorCode, DuplicateDetails, FieldError } from '@shared/contracts';

export const NETWORK_MESSAGE = 'Cannot reach the server. Check that LexLens is running.';

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code?: ApiErrorCode;
  readonly details?: FieldError[] | DuplicateDetails;
  readonly network: boolean;

  constructor(init: {
    status: number;
    message: string;
    code?: ApiErrorCode;
    details?: FieldError[] | DuplicateDetails;
    network?: boolean;
  }) {
    super(init.message);
    this.name = 'ApiRequestError';
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.network = init.network ?? false;
  }

  static networkError(): ApiRequestError {
    return new ApiRequestError({ status: 0, message: NETWORK_MESSAGE, network: true });
  }
}

/** First message per field, for a VALIDATION_FAILED error; empty for anything else. */
export function fieldErrors(err: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (
    err instanceof ApiRequestError &&
    err.code === 'VALIDATION_FAILED' &&
    Array.isArray(err.details)
  ) {
    for (const d of err.details) if (!(d.field in out)) out[d.field] = d.message;
  }
  return out;
}

/** The id of the document that already exists, for DUPLICATE_FILE and DUPLICATE_NUMBER. */
export function duplicateId(err: unknown): number | null {
  if (
    err instanceof ApiRequestError &&
    (err.code === 'DUPLICATE_FILE' || err.code === 'DUPLICATE_NUMBER') &&
    err.details &&
    !Array.isArray(err.details)
  ) {
    return err.details.existingDocumentId;
  }
  return null;
}
