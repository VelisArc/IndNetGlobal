import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let error = 'InternalServerError';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exResponse = exception.getResponse();
      if (typeof exResponse === 'string') {
        message = exResponse;
      } else if (typeof exResponse === 'object') {
        message = (exResponse as any).message || message;
        error = (exResponse as any).error || error;
      }

      // Log 5xx server errors even for HttpExceptions
      if (Number(status) >= 500) {
        this.logger.error(
          `[${request.method}] ${request.url} -> ${status} (requestId=${(request as any).requestId || '-'}): ${message}`,
          exception.stack,
        );
      }
    } else if (exception instanceof Error) {
      // Never leak driver/schema details to the client. Full details stay in
      // the server log only.
      message = 'Internal server error';
      this.logger.error(
        `[${request.method}] ${request.url} -> Unhandled exception (requestId=${(request as any).requestId || '-'}): ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error(
        `[${request.method}] ${request.url} → Unknown exception (requestId=${(request as any).requestId || '-'}): ${JSON.stringify(exception)}`,
      );
    }

    // A 5xx HttpException can still carry an internal message (e.g. a raw
    // database error). Sanitize the public payload for every server error.
    // 503 is the exception: the application throws it deliberately for
    // unconfigured optional providers (OCR, watermark service, ...) and the
    // message is actionable configuration guidance, not internal detail.
    if (Number(status) >= 500) {
      if (exception instanceof HttpException && status === 503) {
        error = 'ServiceUnavailable';
      } else {
        message = 'Internal server error';
        error = 'InternalServerError';
      }
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      requestId: (request as any).requestId,
    });
  }
}
