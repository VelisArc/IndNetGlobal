export function getEnv(key: string, fallback?: string): string {
  const value = process.env[key];
  if (value !== undefined) return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required environment variable: ${key}`);
}

export function getEnvInt(key: string, fallback: number): number {
  const value = process.env[key];
  if (value !== undefined) {
    const parsed = parseInt(value, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function getEnvBool(key: string, fallback: boolean = false): boolean {
  const value = process.env[key];
  if (value !== undefined) {
    return value === 'true' || value === '1' || value === 'yes';
  }
  return fallback;
}
