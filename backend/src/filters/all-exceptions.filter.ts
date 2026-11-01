import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/** HTTP reason phrases so string-message HttpExceptions report the correct
 *  `error` label instead of falling through to `InternalServerError`. */
const REASON_PHRASE: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  412: 'Precondition Failed',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  418: "I'm a teapot",
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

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
    let code: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      error = REASON_PHRASE[status] || 'Error';
      const exResponse = exception.getResponse();
      if (typeof exResponse === 'string') {
        message = exResponse;
      } else if (typeof exResponse === 'object') {
        message = (exResponse as any).message || message;
        error = (exResponse as any).error || REASON_PHRASE[status] || 'Error';
        // Machine-readable action hints (for example PROFILE_REQUIRED) let a
        // client route the person instead of parsing prose.
        if (typeof (exResponse as any).code === 'string') {
          code = (exResponse as any).code;
        }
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
      if (
        exception instanceof HttpException &&
        status === HttpStatus.SERVICE_UNAVAILABLE
      ) {
        error = 'ServiceUnavailable';
      } else {
        message = 'Internal server error';
        error = 'InternalServerError';
      }
    }
    if (Number(status) >= 500) code = undefined;

    response.status(status).json({
      statusCode: status,
      error,
      message,
      ...(code ? { code } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      requestId: (request as any).requestId,
    });
  }
}
