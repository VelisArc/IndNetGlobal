const IS_DEV = process.env.NODE_ENV !== 'production';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const CURRENT_LEVEL: LogLevel = IS_DEV ? 'debug' : 'warn';

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVEL_PRIORITY[level] >= LOG_LEVEL_PRIORITY[CURRENT_LEVEL];
}

function prefix(level: LogLevel): string {
  return `[IndNet:${level.toUpperCase()}]`;
}

export const logger = {
  debug(message?: unknown, ...args: unknown[]): void {
    if (shouldLog('debug')) {
      console.debug(prefix('debug'), message, ...args);
    }
  },
  info(message?: unknown, ...args: unknown[]): void {
    if (shouldLog('info')) {
      console.info(prefix('info'), message, ...args);
    }
  },
  warn(message?: unknown, ...args: unknown[]): void {
    if (shouldLog('warn')) {
      console.warn(prefix('warn'), message, ...args);
    }
  },
  error(message?: unknown, ...args: unknown[]): void {
    if (shouldLog('error')) {
      console.error(prefix('error'), message, ...args);
    }
  },
};
