const RETRY_DELAYS_MS = [30_000, 120_000, 600_000, 3_600_000];
const MAX_RETRY_AFTER_MS = 3_600_000;
export const WEBHOOK_MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

export function isRetryableWebhookStatus(status: number): boolean {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function retryAfterDelay(value: string | null, now: number): number {
  if (!value) return 0;
  const seconds = Number(value.trim());
  const requestedMs = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - now;
  return Number.isFinite(requestedMs) && requestedMs > 0
    ? Math.min(requestedMs, MAX_RETRY_AFTER_MS)
    : 0;
}

export function planWebhookRetry(
  attemptCount: number,
  retryable: boolean,
  retryAfter: string | null = null,
  now = Date.now(),
): { retry: boolean; nextAttemptAt: Date | null } {
  if (!retryable || attemptCount >= WEBHOOK_MAX_ATTEMPTS) {
    return { retry: false, nextAttemptAt: null };
  }

  const delay = Math.max(
    RETRY_DELAYS_MS[Math.max(0, attemptCount - 1)] || MAX_RETRY_AFTER_MS,
    retryAfterDelay(retryAfter, now),
  );
  return { retry: true, nextAttemptAt: new Date(now + delay) };
}
