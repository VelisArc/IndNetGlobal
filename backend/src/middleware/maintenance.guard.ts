import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { appConfig } from '../config/app.config';
import { PlatformFlagsService } from '../platform-flags/platform-flags.service';

/**
 * Platform maintenance switch.
 *
 * The deploy-time `MAINTENANCE_MODE` env switch and the live
 * `maintenance_mode` feature flag are both honoured here. Health probes, API
 * docs, payment webhooks, auth and admin routes stay reachable so operators
 * can sign in and turn maintenance mode back off.
 *
 * This is a global guard (not Express middleware) because it must reliably
 * receive PlatformFlagsService through Nest's DI container; a manually
 * constructed middleware instance silently lost the flag service and only
 * honoured the env switch.
 */
@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(private readonly platformFlags: PlatformFlagsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    let enabled = appConfig.maintenanceMode;
    if (!enabled) {
      enabled = await this.platformFlags
        .isEnabled('maintenance_mode')
        .catch(() => false);
    }
    if (!enabled) return true;

    const request = context.switchToHttp().getRequest();
    if (this.isExempt(request.path || '')) return true;

    throw new ServiceUnavailableException(
      'Service is temporarily unavailable due to scheduled maintenance. Please try again later.',
    );
  }

  private isExempt(path: string): boolean {
    const normalized = (path || '').replace(/\/+$/, '') || '/';
    return (
      normalized === '/' ||
      normalized === '/healthz' ||
      normalized === '/readyz' ||
      normalized.startsWith('/api/docs') ||
      normalized.startsWith('/api/v1/webhooks/') ||
      normalized.startsWith('/api/v1/auth/') ||
      normalized.startsWith('/api/v1/private/admin') ||
      normalized.startsWith('/uploads/')
    );
  }
}
