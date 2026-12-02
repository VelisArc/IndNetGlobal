import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, from, of, switchMap, tap, throwError } from 'rxjs';
import {
  IDEMPOTENT_KEY,
  IdempotentOptions,
} from '../idempotent.decorator';
import { IdempotencyService } from '../idempotency.service';
import { IdempotencyReceipt } from '../entities/idempotency-receipt.entity';

/** Methods that may carry a side effect worth protecting. */
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Executes an idempotent route at most once per key.
 *
 * The interceptor is opt-in: a route has to carry the `@Idempotent()`
 * decorator for the protection to apply, so existing endpoints keep their
 * current behaviour until they are deliberately made retry-safe.
 *
 * The flow is:
 *
 * 1. Read the `Idempotency-Key` header. Without it the request runs
 *    unchanged (or is rejected, when the decorator marks the key as
 *    required).
 * 2. Claim the key. A completed receipt replays the original response; a
 *    key that another attempt currently owns is refused with 409; a key
 *    used with a different payload is refused with 409 as well.
 * 3. Run the handler and store its response, or record the failure so the
 *    key can be retried.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly idempotency: IdempotencyService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const options = this.reflector.get<IdempotentOptions | undefined>(
      IDEMPOTENT_KEY,
      context.getHandler(),
    );
    if (!options) return next.handle();

    const http = context.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();

    const method = String(request?.method || 'POST').toUpperCase();
    if (!MUTATING.has(method)) return next.handle();

    const rawKey = IdempotencyService.extractKey(request?.headers);
    if (!rawKey) {
      if (options.required) {
        return throwError(
          () =>
            new ConflictException(
              'This endpoint requires an Idempotency-Key header',
            ),
        );
      }
      return next.handle();
    }

    const organizationId = this.resolveOrganizationId(request);
    if (!organizationId) {
      // Without a tenant there is no safe scope for the key, so the request
      // runs unprotected rather than under a shared global key.
      this.logger.warn(
        'An idempotent request arrived without an organization context; executing it unprotected',
      );
      return next.handle();
    }

    const path = String(request?.path || request?.url || '/').split('?')[0];
    const actorUserId = request?.user?.id ?? request?.user?.sub ?? null;

    return from(
      this.idempotency.claim({
        organization_id: organizationId,
        idempotency_key: rawKey,
        method,
        path,
        body: request?.body,
        actor_user_id: actorUserId,
        resource_type: options.resourceType ?? null,
        ttl_seconds: options.ttlSeconds,
        lock_timeout_seconds: options.lockTimeoutSeconds,
      }),
    ).pipe(
      switchMap((claim) => {
        if (claim.outcome === 'in_flight') {
          return throwError(
            () =>
              new ConflictException(
                'A request with this Idempotency-Key is already in progress',
              ),
          );
        }

        if (claim.outcome === 'replay') {
          void this.idempotency.markReplayed(claim.receipt);
          void this.idempotency.auditReplay(
            organizationId,
            claim.receipt,
            actorUserId,
          );

          // The replay is a completed response of the original request, so
          // the status code travels with it.
          if (response?.status && typeof response.status === 'function') {
            response.status(claim.status);
          }
          for (const [name, value] of Object.entries(claim.headers ?? {})) {
            if (response?.setHeader) response.setHeader(name, value);
          }
          if (response?.setHeader) {
            response.setHeader('Idempotency-Replayed', 'true');
            response.setHeader(
              'Idempotency-Key',
              claim.receipt.idempotency_key,
            );
          }

          return of(claim.body);
        }

        return next.handle().pipe(
          tap({
            next: (payload) => {
              void this.storeResponse(
                claim.receipt,
                response,
                payload,
                options,
              );
            },
            error: (error) => {
              void this.idempotency
                .fail(claim.receipt, error)
                .catch((failure) => {
                  this.logger.error(
                    `Could not record the failed idempotent attempt ${claim.receipt.id}: ${failure?.message || failure}`,
                  );
                });
            },
          }),
        );
      }),
    );
  }

  /**
   * Resolves the tenant of the request.
   *
   * The authenticated principal publishes every spelling of the tenant, so
   * the first one that carries a value wins.
   */
  private resolveOrganizationId(request: any): string | null {
    const user = request?.user;
    const candidates = [
      user?.organization_id,
      user?.organizationId,
      user?.orgId,
      request?.orgId,
      request?.apiKeyContext?.organization_id,
      request?.apiKeyContext?.organizationId,
    ];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
    return null;
  }

  /**
   * Stores the original response so later retries can replay it.
   */
  private async storeResponse(
    receipt: IdempotencyReceipt,
    response: any,
    payload: unknown,
    options: IdempotentOptions,
  ): Promise<void> {
    try {
      const status =
        typeof response?.statusCode === 'number'
          ? response.statusCode
          : response?.statusCode ?? 200;

      await this.idempotency.complete(receipt, {
        status: Number(status) || 200,
        body: payload,
        headers: response?.getHeaders?.() ?? {},
        resource_type: options.resourceType ?? receipt.resource_type ?? null,
        resource_id: this.resolveResourceId(payload),
      });
    } catch (error: any) {
      // The business operation already succeeded; failing to store the
      // receipt must not turn a successful write into an error response.
      this.logger.error(
        `Could not store the idempotency receipt ${receipt.id}: ${error?.message || error}`,
      );
    }
  }

  /**
   * Extracts the identifier of the resource a response refers to.
   */
  private resolveResourceId(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object') return null;
    const candidate = payload as { id?: unknown; data?: { id?: unknown } };
    if (typeof candidate.id === 'string') return candidate.id;
    if (typeof candidate.data?.id === 'string') return candidate.data.id;
    return null;
  }
}
