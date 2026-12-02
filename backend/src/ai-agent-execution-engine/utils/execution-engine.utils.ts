/**
 * Utility functions for AI Agent Execution Engine
 */

/**
 * Calculate exponential backoff delay
 */
export function calculateBackoff(
  attempt: number,
  baseDelay: number,
  multiplier: number,
  maxDelay: number,
): number {
  const delay = baseDelay * Math.pow(multiplier, attempt - 1);
  return Math.min(delay, maxDelay);
}

/**
 * Format duration in milliseconds to human readable string
 */
export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) {
    return `${durationMs}ms`;
  }
  if (durationMs < 60000) {
    return `${(durationMs / 1000).toFixed(2)}s`;
  }
  if (durationMs < 3600000) {
    return `${(durationMs / 60000).toFixed(2)}m`;
  }
  return `${(durationMs / 3600000).toFixed(2)}h`;
}

/**
 * Check if error is retryable based on error code
 */
export function isRetryableError(error: Error | string): boolean {
  const retryableCodes = [
    'TIMEOUT',
    'NETWORK_ERROR',
    'RESOURCE_UNAVAILABLE',
    'SERVICE_UNAVAILABLE',
    'RATE_LIMIT',
    'INTERNAL_SERVER_ERROR',
    'BAD_GATEWAY',
  ];

  const message = typeof error === 'string' ? error : error.message;
  const code = typeof error === 'string' ? error : (error as any).code;

  return retryableCodes.includes(code) || retryableCodes.some(c => message.includes(c));
}

/**
 * Validate execution input
 */
export function validateExecutionInput(input: Record<string, any>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!input.installation_id || typeof input.installation_id !== 'string') {
    errors.push('installation_id is required and must be a string');
  }

  if (!input.name || typeof input.name !== 'string') {
    errors.push('name is required and must be a string');
  }

  if (!input.input_data || typeof input.input_data !== 'object') {
    errors.push('input_data is required and must be an object');
  }

  if (input.trigger && !['manual', 'scheduled', 'webhook', 'api', 'automation', 'event', 'batch'].includes(input.trigger)) {
    errors.push('trigger must be one of: manual, scheduled, webhook, api, automation, event, batch');
  }

  if (input.timeout_ms !== undefined && (typeof input.timeout_ms !== 'number' || input.timeout_ms <= 0)) {
    errors.push('timeout_ms must be a positive number');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Generate execution ID
 */
export function generateExecutionId(prefix?: string): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return prefix ? `${prefix}-${timestamp}-${random}` : `${timestamp}-${random}`;
}

/**
 * Truncate string if too long
 */
export function truncateString(str: string, maxLength: number, suffix = '...'): string {
  if (str.length <= maxLength) {
    return str;
  }
  return str.substring(0, maxLength - suffix.length) + suffix;
}

/**
 * Deep merge objects
 */
export function deepMerge<T extends Record<string, any>>(base: T, override: Partial<T>): T {
  const result: Record<string, any> = { ...base };
  for (const key in override) {
    const val = override[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      result[key] = deepMerge((result[key] || {}) as Record<string, any>, val as Record<string, any>);
    } else if (val !== undefined) {
      result[key] = val;
    }
  }
  return result as T;
}