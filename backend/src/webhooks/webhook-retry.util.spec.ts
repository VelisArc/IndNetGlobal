import {
  isRetryableWebhookStatus,
  planWebhookRetry,
  WEBHOOK_MAX_ATTEMPTS,
} from './webhook-retry.util';

describe('webhook delivery retry policy', () => {
  it('retries transient statuses on a bounded exponential schedule', () => {
    const now = 1_800_000_000_000;
    expect(isRetryableWebhookStatus(429)).toBe(true);
    expect(isRetryableWebhookStatus(503)).toBe(true);
    expect(isRetryableWebhookStatus(404)).toBe(false);
    expect(planWebhookRetry(1, true, null, now).nextAttemptAt).toEqual(
      new Date(now + 30_000),
    );
    expect(planWebhookRetry(2, true, null, now).nextAttemptAt).toEqual(
      new Date(now + 120_000),
    );
  });

  it('honors Retry-After and ends after five attempts', () => {
    const now = 1_800_000_000_000;
    expect(planWebhookRetry(1, true, '120', now).nextAttemptAt).toEqual(
      new Date(now + 120_000),
    );
    expect(planWebhookRetry(WEBHOOK_MAX_ATTEMPTS, true, null, now)).toEqual({
      retry: false,
      nextAttemptAt: null,
    });
    expect(planWebhookRetry(1, false, null, now)).toEqual({
      retry: false,
      nextAttemptAt: null,
    });
  });
});
