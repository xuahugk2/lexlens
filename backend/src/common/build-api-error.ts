import { STATUS_CODES } from 'node:http';
import type { ApiError, ApiErrorCode } from '@shared/contracts';

export function buildApiError(
  statusCode: number,
  message: string,
  code?: ApiErrorCode,
  details?: ApiError['details'],
): ApiError {
  const body: ApiError = { statusCode, error: STATUS_CODES[statusCode] ?? 'Error', message };
  if (code !== undefined) body.code = code;
  if (details !== undefined) body.details = details;
  return body;
}
