import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { RateLimitExceededError } from '../../infrastructure/redis/rate-limiter.service';
import { BudgetExceededError } from '../../application/conversation/use-cases/send-message.use-case';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const correlationId = request.headers['x-correlation-id'];

    if (exception instanceof RateLimitExceededError) {
      response
        .status(HttpStatus.TOO_MANY_REQUESTS)
        .setHeader('Retry-After', String(exception.retryAfterSeconds))
        .json({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'RATE_LIMIT_EXCEEDED',
          message: exception.message,
          retryAfterSeconds: exception.retryAfterSeconds,
          correlationId,
        });
      return;
    }

    if (exception instanceof BudgetExceededError) {
      response.status(HttpStatus.TOO_MANY_REQUESTS).json({
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'BUDGET_EXCEEDED',
        message: exception.message,
        usage: {
          tokensUsedToday: exception.snapshot.tokensUsedToday,
          tokensRemaining: exception.snapshot.tokensRemaining,
          costUsdToday: exception.snapshot.costUsdToday,
          costRemainingUsd: exception.snapshot.costRemainingUsd,
        },
        correlationId,
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      response.status(status).json(
        typeof body === 'string'
          ? { statusCode: status, message: body, correlationId }
          : { ...(body as object), correlationId },
      );
      return;
    }

    this.logger.error(`Unhandled exception: ${(exception as Error)?.stack || exception}`);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      correlationId,
    });
  }
}
