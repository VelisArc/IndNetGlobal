import './load-env';
import { getEnv, getEnvInt, getEnvBool } from '../utils/env.util';

const isProduction = process.env.NODE_ENV === 'production';

function getSecret(key: string, devFallback: string): string {
  if (process.env[key]) return process.env[key];
  if (isProduction) {
    throw new Error(`${key} is required in production`);
  }
  return devFallback;
}

/**
 * Number of reverse proxies in front of Node that may be trusted to append to
 * X-Forwarded-For. The production topology is
 * client -> Cloudflare -> nginx (TLS) -> Node, i.e. two trusted hops, so the
 * default is 2. Deployments behind a single proxy should set 1; direct
 * connections must set 0. A negative or absurd value would either let clients
 * spoof their address or make Express throw at boot, so it is rejected.
 */
function getTrustProxyHops(): number {
  const hops = getEnvInt('TRUST_PROXY_HOPS', 2);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 10');
  }
  return hops;
}

export interface AppConfig {
  port: number;
  nodeEnv: string;
  apiPrefix: string;
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtExpiresIn: string;
  jwtRefreshExpiresIn: string;
  bcryptSaltRounds: number;
  corsOrigins: string[];
  uploadDir: string;
  uploadMaxSize: string;
  uploadAllowedMimeTypes: string[];
  uploadMaxFiles: number;
  redisUrl: string;
  elasticsearchUrl: string;
  awsRegion: string;
  awsAccessKeyId: string;
  awsSecretAccessKey: string;
  awsS3Bucket: string;
  emailFrom: string;
  resendApiKey: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  supportEmail: string;
  passwordMinLength: number;
  passwordRequireSpecialChars: boolean;
  passwordResetTokenExpiryMinutes: number;
  emailVerificationTokenExpiryMinutes: number;
  invitationTokenExpiryDays: number;
  maxLoginAttempts: number;
  lockoutDurationMinutes: number;
  otpLength: number;
  otpExpiryMinutes: number;
  sessionExpiryHours: number;
  maxSessionsPerUser: number;
  defaultPageSize: number;
  maxPageSize: number;
  cacheTtlSeconds: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  trustProxyHops: number;
  maintenanceMode: boolean;
}

export const appConfig: AppConfig = {
  port: parseInt(getEnv('PORT', '3001'), 10),
  nodeEnv: getEnv('NODE_ENV', 'development'),
  apiPrefix: 'api/v1',
  jwtSecret: getSecret(
    'JWT_SECRET',
    'dev-only-access-token-secret-rotate-before-production-64-characters-minimum',
  ),
  jwtRefreshSecret: getSecret(
    'JWT_REFRESH_SECRET',
    'dev-only-refresh-token-secret-rotate-before-production-64-characters-minimum',
  ),
  jwtExpiresIn: getEnv('JWT_EXPIRES_IN', '15m'),
  jwtRefreshExpiresIn: getEnv('JWT_REFRESH_EXPIRES_IN', '7d'),
  bcryptSaltRounds: parseInt(getEnv('BCRYPT_SALT_ROUNDS', '12'), 10),
  corsOrigins: getEnv(
    'CORS_ORIGINS',
    getEnv(
      'CORS_ORIGIN',
      getEnv('FRONTEND_URL', 'http://localhost:3000,http://localhost:8080'),
    ),
  ).split(','),
  uploadDir: getEnv('UPLOAD_DIR', './uploads'),
  uploadMaxSize: getEnv('UPLOAD_MAX_SIZE', '10485760'),
  redisUrl: getEnv(
    'REDIS_URL',
    getEnv('REDIS_HOST', '')
      ? `redis://${getEnv('REDIS_HOST', 'localhost')}:${getEnv('REDIS_PORT', '6379')}`
      : 'redis://localhost:6379',
  ),
  elasticsearchUrl: getEnv('ELASTICSEARCH_URL', 'http://localhost:9200'),
  awsRegion: getEnv('AWS_REGION', 'ap-south-1'),
  awsAccessKeyId: getEnv('AWS_ACCESS_KEY_ID', ''),
  awsSecretAccessKey: getEnv('AWS_SECRET_ACCESS_KEY', ''),
  awsS3Bucket: getEnv('AWS_S3_BUCKET', 'indnetglobal-uploads'),
  emailFrom: getEnv('EMAIL_FROM', 'noreply@indnet.in'),
  resendApiKey: getEnv('RESEND_API_KEY', ''),
  smtpHost: getEnv('SMTP_HOST', ''),
  smtpPort: parseInt(getEnv('SMTP_PORT', '587'), 10),
  smtpUser: getEnv('SMTP_USER', ''),
  smtpPass: getEnv('SMTP_PASS', ''),
  supportEmail: getEnv('SUPPORT_EMAIL', 'support@indnet.in'),
  passwordResetTokenExpiryMinutes: parseInt(
    getEnv('PASSWORD_RESET_TOKEN_EXPIRY_MINUTES', '10'),
    10,
  ),
  emailVerificationTokenExpiryMinutes: parseInt(
    getEnv('EMAIL_VERIFICATION_TOKEN_EXPIRY_MINUTES', '1440'),
    10,
  ),
  invitationTokenExpiryDays: parseInt(
    getEnv('INVITATION_TOKEN_EXPIRY_DAYS', '7'),
    10,
  ),
  passwordMinLength: getEnvInt('PASSWORD_MIN_LENGTH', 8),
  passwordRequireSpecialChars: getEnvBool(
    'PASSWORD_REQUIRE_SPECIAL_CHARS',
    true,
  ),
  maxLoginAttempts: getEnvInt('MAX_LOGIN_ATTEMPTS', 5),
  lockoutDurationMinutes: getEnvInt('LOCKOUT_DURATION_MINUTES', 30),
  otpLength: getEnvInt('OTP_LENGTH', 6),
  otpExpiryMinutes: getEnvInt('OTP_EXPIRY_MINUTES', 10),
  sessionExpiryHours: getEnvInt('SESSION_EXPIRY_HOURS', 24),
  maxSessionsPerUser: getEnvInt('MAX_SESSIONS_PER_USER', 10),
  uploadAllowedMimeTypes: getEnv(
    'UPLOAD_ALLOWED_MIME_TYPES',
    'application/pdf,image/png,image/jpeg,image/webp,image/gif,text/plain,text/csv,application/msword,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip',
  ).split(','),
  uploadMaxFiles: getEnvInt('UPLOAD_MAX_FILES', 10),
  defaultPageSize: getEnvInt('DEFAULT_PAGE_SIZE', 20),
  maxPageSize: getEnvInt('MAX_PAGE_SIZE', 100),
  cacheTtlSeconds: getEnvInt('CACHE_TTL_SECONDS', 300),
  rateLimitWindowMs: getEnvInt(
    'RATE_LIMIT_WINDOW_MS',
    getEnvInt('RATE_LIMIT_TTL_MS', 60000),
  ),
  rateLimitMaxRequests: getEnvInt(
    'RATE_LIMIT_MAX_REQUESTS',
    getEnvInt('RATE_LIMIT_MAX', 120),
  ),
  trustProxyHops: getTrustProxyHops(),
  maintenanceMode: getEnvBool('MAINTENANCE_MODE', false),
};
