import { PipeTransform } from '@nestjs/common';
import { AppError } from './app-error';

export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d{1,15}$/.test(value) || Number(value) < 1) {
      throw new AppError(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [
        { field: 'id', message: 'id must be a positive integer' },
      ]);
    }
    return Number(value);
  }
}
