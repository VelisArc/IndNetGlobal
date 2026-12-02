import { SetMetadata } from '@nestjs/common';

export const IDEMPOTENT_KEY = 'idempotent_request';

export interface IdempotentOptions {
  /**
   * How long the receipt is retained for replay, in seconds.
   * Defaults to 24 hours; the service clamps this to a sane range.
   */
  ttlSeconds?: number;
  /**
   * How long an in-flight execution may hold its lock before another attempt
   * may take it over, in seconds.
   */
  lockTimeoutSeconds?: number;
  /**
   * Require the caller to send an `Idempotency-Key` header.
   *
   * When false (the default) a request without the header is executed
   * normally and simply is not protected against retries.
   */
  required?: boolean;
  /**
   * The resource type recorded on the receipt, for the audit trail.
   */
  resourceType?: string;
}

/**
 * Marks a route as idempotent.
 *
 * With the header present, the first call executes and its response is
 * stored; every later call with the same key receives that stored response
 * instead of repeating the side effect.
 */
export const Idempotent = (options: IdempotentOptions = {}) =>
  SetMetadata(IDEMPOTENT_KEY, options);
