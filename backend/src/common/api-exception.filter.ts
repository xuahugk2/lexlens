import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { AppError } from './app-error';
import { buildApiError } from './build-api-error';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ApiExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof AppError) {
      const status = exception.getStatus();
      res
        .status(status)
        .json(buildApiError(status, exception.message, exception.code, exception.details));
      return;
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 413) {
        res
          .status(413)
          .json(
            buildApiError(
              413,
              'The file is larger than the allowed upload size.',
              'FILE_TOO_LARGE',
            ),
          );
        return;
      }
      const message = status === 404 ? 'Not found.' : exception.message;
      res
        .status(status)
        .json(buildApiError(status, message, status === 404 ? 'NOT_FOUND' : undefined));
      return;
    }
    this.logger.error(
      exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
    );
    res.status(500).json(buildApiError(500, 'Unexpected server error.'));
  }
}
