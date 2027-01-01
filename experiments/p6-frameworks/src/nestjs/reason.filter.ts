import { Catch, HttpException, type ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { describeError } from '@showtape/harness';

/** Answers 500 with the real reason, which NestJS would only write to its log. */
@Catch()
export class ReasonFilter extends BaseExceptionFilter {
  override catch(error: unknown, host: ArgumentsHost): void {
    const reason = error instanceof HttpException ? error : new HttpException(describeError(error), 500);
    super.catch(reason, host);
  }
}
