import { Module, Global } from '@nestjs/common';
import { SecurityHeadersMiddleware } from './security-headers.middleware';
import { RequestLoggerMiddleware } from './request-logger.middleware';
import { RateLimitMiddleware } from './rate-limit.middleware';

@Global()
@Module({
  providers: [
    SecurityHeadersMiddleware,
    RequestLoggerMiddleware,
    RateLimitMiddleware,
  ],
  exports: [
    SecurityHeadersMiddleware,
    RequestLoggerMiddleware,
    RateLimitMiddleware,
  ],
})
export class MiddlewareModule {}