import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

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

  /**
   * Translate common database constraint failures into client errors.
   * Anything unrecognised stays a 500 so a genuine server fault is still
   * visible in monitoring and never masquerades as bad input.
   */
  private classifyDatabaseError(
    exception: Error,
  ): { status: number; message: string; code: string } | null {
    if (!(exception instanceof QueryFailedError)) return null;
    const driverError = (exception as any).driverError || {};
    const rawCode = String((exception as any).code || driverError.code || '');
    const detail = `${(exception as any).message || ''} ${driverError.message || ''}`;

    if (['40001', '40P01'].includes(rawCode))
      return {
        status: HttpStatus.CONFLICT,
        message:
          'This operation conflicted with another update. Refresh before retrying.',
        code: 'CONCURRENT_UPDATE',
      };
    if (
      ['53300', '57P01', '57014', 'ECONNREFUSED', 'ETIMEDOUT'].includes(rawCode)
    )
      return {
        status: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          'Database is temporarily unavailable. Check the operation status before retrying.',
        code: 'DATABASE_UNAVAILABLE',
      };
    if (
      rawCode === '23514' &&
      /Open incoming commitments|On-order stock cannot|advanced inventory version|Inventory version cannot/.test(
        detail,
      )
    )
      return {
        status: HttpStatus.CONFLICT,
        message:
          'Stock or purchase-order commitments changed. Refresh and resolve open incoming stock first.',
        code: 'STOCK_COMMITMENT_CONFLICT',
      };

    if (
      rawCode === '23505' ||
      /UNIQUE constraint failed|duplicate key value/i.test(detail)
    ) {
      return {
        status: HttpStatus.CONFLICT,
        message: 'A record with these details already exists',
        code: 'DUPLICATE_RESOURCE',
      };
    }
    if (
      rawCode === '23503' ||
      /FOREIGN KEY constraint failed|violates foreign key/i.test(detail)
    ) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'A referenced record does not exist',
        code: 'INVALID_REFERENCE',
      };
    }
    if (
      rawCode === '23502' ||
      /NOT NULL constraint failed|null value in column/i.test(detail)
    ) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'A required field is missing',
        code: 'MISSING_REQUIRED_FIELD',
      };
    }
    if (rawCode === '22P02' || /invalid input syntax/i.test(detail)) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'A field contains an invalid value',
        code: 'INVALID_VALUE',
      };
    }
    if (rawCode === '23514' || /CHECK constraint failed/i.test(detail)) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'A field contains a value outside the allowed range',
        code: 'INVALID_VALUE',
      };
    }
    return null;
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const safePath = String(request.url || '').split('?')[0];
    const databaseCode =
      exception instanceof QueryFailedError
        ? String((exception as any).driverError?.code || 'unknown')
            .replace(/[^A-Za-z0-9_]/g, '')
            .slice(0, 32)
        : undefined;

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let error = 'InternalServerError';
    let code: string | undefined;
    let extra: Record<string, unknown> = {};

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
        // Preserve safe account lifecycle metadata so the login screen can
        // route deactivated users (<=30d) to OTP reactivation and block
        // post-30d deleted users with their support recovery deadline.
        if (
          status < 500 &&
          code &&
          ['ACCOUNT_DEACTIVATED', 'ACCOUNT_DELETED', 'ACCOUNT_DEACTIVATED_BY_ADMIN'].includes(code)
        ) {
          const allowedKeys = [
            'can_self_reactivate',
            'email',
            'deletion_requested_at',
            'scheduled_deletion_at',
            'deletion_applied_at',
            'permanent_purge_at',
            'requires_2fa',
          ] as const;
          for (const key of allowedKeys) {
            if ((exResponse as any)[key] !== undefined) {
              extra[key] = (exResponse as any)[key];
            }
          }
        }
      }

      // Log 5xx server errors even for HttpExceptions
      if (Number(status) >= 500) {
        this.logger.error(
          `[${request.method}] ${safePath} -> ${status} (requestId=${(request as any).requestId || '-'}): ${message}`,
          exception.stack,
        );
      }
    } else if (exception instanceof Error) {
      // Constraint violations are client mistakes (a referenced row that does
      // not exist, a duplicate key, a value that cannot be stored), not server
      // faults. Map the common ones to 4xx with a stable, non-leaky message
      // instead of returning an opaque 500.
      const constraint = this.classifyDatabaseError(exception);
      if (constraint) {
        status = constraint.status;
        error = REASON_PHRASE[status] || 'Bad Request';
        message = constraint.message;
        code = constraint.code;
        this.logger.warn(
          `[${request.method}] ${safePath} -> ${status} ${code} (requestId=${(request as any).requestId || '-'}, databaseCode=${databaseCode})`,
        );
      } else {
        // body-parser / undici failures carry an HTTP status but are not
        // HttpException instances. Without this branch malformed JSON or an
        // oversized payload surfaced as an opaque 500.
        const rawStatus = Number(
          (exception as any).status ?? (exception as any).statusCode,
        );
        if (
          Number.isInteger(rawStatus) &&
          rawStatus >= 400 &&
          rawStatus < 500
        ) {
          status = rawStatus;
          error = REASON_PHRASE[status] || 'Bad Request';
          if (status === 413) {
            message = 'Request body is too large';
          } else if (status === 415) {
            message = 'Unsupported request content type';
          } else {
            message =
              status === 400
                ? 'Malformed request body'
                : (exception as any).message || 'Request rejected';
          }
        } else {
          // Never leak driver/schema details to the client. Full details stay in
          // the server log only.
          message = 'Internal server error';
          this.logger.error(
            `[${request.method}] ${safePath} -> Unhandled exception (requestId=${(request as any).requestId || '-'}): ${databaseCode ? `databaseCode=${databaseCode}` : exception.message}`,
            databaseCode ? undefined : exception.stack,
          );
        }
      }
    } else {
      this.logger.error(
        `[${request.method}] ${safePath} → Unknown exception (requestId=${(request as any).requestId || '-'})`,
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
        status === Number(HttpStatus.SERVICE_UNAVAILABLE)
      ) {
        error = 'ServiceUnavailable';
      } else {
        message = 'Internal server error';
        error = 'InternalServerError';
      }
    }
    if (Number(status) >= 500) {
      code = undefined;
      extra = {};
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      ...(code ? { code } : {}),
      ...extra,
      timestamp: new Date().toISOString(),
      path: safePath,
      method: request.method,
      requestId: (request as any).requestId,
    });
  }
}
