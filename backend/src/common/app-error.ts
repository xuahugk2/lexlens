import { HttpException } from '@nestjs/common';
import type { ApiErrorCode, DuplicateDetails, FieldError } from '@shared/contracts';

export class AppError extends HttpException {
  constructor(
    status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: FieldError[] | DuplicateDetails,
  ) {
    super(message, status);
  }
}
