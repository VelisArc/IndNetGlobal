import { Controller, Get } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from './auth/decorators/public.decorator';

@Controller()
@SkipThrottle()
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Public()
  @Get('healthz')
  health() {
    return {
      status: 'ok',
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      service: 'indnetglobal-backend',
    };
  }

  @Public()
  @Get('readyz')
  async readiness() {
    await this.dataSource.query('SELECT 1');
    return {
      status: 'ready',
      database: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
