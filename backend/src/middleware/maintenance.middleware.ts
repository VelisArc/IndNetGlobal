import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { appConfig } from '../config/app.config';

@Injectable()
export class MaintenanceMiddleware implements NestMiddleware {
  private readonly logger = new Logger('Maintenance');

  private readonly bypassIps: string[] = (
    process.env.MAINTENANCE_BYPASS_IPS || ''
  )
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);

  use(req: Request, res: Response, next: NextFunction): void {
    if (!appConfig.maintenanceMode) {
      return next();
    }

    // Health probes, API docs and payment webhooks must keep working while
    // the rest of the platform is in maintenance mode.
    const path = (req.path || '').replace(/\/+$/, '');
    if (
      path === '/healthz' ||
      path === '/readyz' ||
      path.startsWith('/api/docs') ||
      path.startsWith('/api/v1/webhooks/')
    ) {
      return next();
    }

    const ip = req.ip || req.connection.remoteAddress || '';

    // Liveness/readiness probes and documentation must stay reachable while
    // the platform is in maintenance, otherwise the orchestrator would keep
    // restarting an intentionally paused deployment.
    if (
      req.path === '/' ||
      req.path === '/healthz' ||
      req.path === '/readyz' ||
      req.path.startsWith('/api/docs') ||
      req.path.startsWith('/uploads/')
    ) {
      return next();
    }

    if (this.bypassIps.includes(ip)) {
      this.logger.warn(`Bypassing maintenance mode for IP: ${ip}`);
      return next();
    }

    const adminEmail = (process.env.ADMIN_EMAIL || appConfig.adminEmail || '')
      .trim()
      .toLowerCase();
    if (
      req.path === '/api/v1/auth/login' &&
      adminEmail &&
      String(req.body?.email || '').trim().toLowerCase() === adminEmail
    ) {
      this.logger.warn(
        `Bypassing maintenance mode for admin: ${req.body.email}`,
      );
      return next();
    }

    res.status(503).json({
      statusCode: 503,
      message:
        'Service is temporarily unavailable due to scheduled maintenance. Please try again later.',
      error: 'Service Unavailable',
      retryAfter: 3600,
    });
  }
}
