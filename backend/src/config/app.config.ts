import { getEnv } from '../utils/env.util';

const isProduction = process.env.NODE_ENV === 'production';

function getSecret(key: string, devFallback: string): string {
  if (process.env[key]) return process.env[key] as string;
  if (isProduction) {
    throw new Error(`${key} is required in production`);
  }
  return devFallback;
}

export const appConfig = {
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
    'http://localhost:3000,http://localhost:8080',
  ).split(','),
  uploadDir: getEnv('UPLOAD_DIR', './uploads'),
  uploadMaxSize: getEnv('UPLOAD_MAX_SIZE', '10485760'),
  redisUrl: getEnv('REDIS_URL', 'redis://localhost:6379'),
  elasticsearchUrl: getEnv('ELASTICSEARCH_URL', 'http://localhost:9200'),
  awsRegion: getEnv('AWS_REGION', 'ap-south-1'),
  awsAccessKeyId: getEnv('AWS_ACCESS_KEY_ID', ''),
  awsSecretAccessKey: getEnv('AWS_SECRET_ACCESS_KEY', ''),
  awsS3Bucket: getEnv('AWS_S3_BUCKET', 'indnetglobal-uploads'),
  emailFrom: getEnv('EMAIL_FROM', 'noreply@indnetglobal.com'),
  resendApiKey: getEnv('RESEND_API_KEY', ''),
  smtpHost: getEnv('SMTP_HOST', ''),
  smtpPort: parseInt(getEnv('SMTP_PORT', '587'), 10),
  smtpUser: getEnv('SMTP_USER', ''),
  smtpPass: getEnv('SMTP_PASS', ''),
  twilioSid: getEnv('TWILIO_SID', ''),
  twilioToken: getEnv('TWILIO_TOKEN', ''),
  twilioFrom: getEnv('TWILIO_FROM', ''),
  adminEmail: getEnv('ADMIN_EMAIL', 'admin@indnetglobal.com'),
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
  maxLoginAttempts: parseInt(getEnv('MAX_LOGIN_ATTEMPTS', '5'), 10),
  lockoutDurationMinutes: parseInt(
    getEnv('LOCKOUT_DURATION_MINUTES', '30'),
    10,
  ),
};
