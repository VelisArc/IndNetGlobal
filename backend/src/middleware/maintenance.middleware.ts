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

    const ip = req.ip || req.connection.remoteAddress || '';

    if (this.bypassIps.includes(ip)) {
      this.logger.warn(`Bypassing maintenance mode for IP: ${ip}`);
      return next();
    }

    if (
      req.path === '/api/v1/auth/login' &&
      req.body?.email === process.env.ADMIN_EMAIL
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
