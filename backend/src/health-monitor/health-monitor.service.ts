import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { HealthCheck } from './entities/health-check.entity';

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';
export type HealthComponent = 'database' | 'redis' | 'storage' | 'email' | 'payment_gateway' | 'ai' | 'webhook' | 'system';

@Injectable()
export class HealthMonitorService {
  private readonly logger = new Logger(HealthMonitorService.name);

  constructor(
    @InjectRepository(HealthCheck)
    private readonly checkRepo: Repository<HealthCheck>,
    private readonly dataSource: DataSource,
  ) {}

  async getStatus() {
    const checks = await this.checkRepo.find({
      order: { checked_at: 'DESC' },
      take: 50,
    });
    const latest: Record<string, HealthCheck> = {};
    for (const c of checks) {
      if (!latest[c.component] || c.checked_at > latest[c.component].checked_at) {
        latest[c.component] = c;
      }
    }
    const overall = this.overallStatus(Object.values(latest));
    return {
      status: overall,
      components: Object.values(latest),
      checked_at: new Date().toISOString(),
    };
  }

  async runChecks() {
    const results: HealthCheck[] = [];
    const components: HealthComponent[] = ['database', 'redis', 'storage', 'email', 'payment_gateway', 'ai', 'webhook', 'system'];
    for (const component of components) {
      const result = await this.checkComponent(component);
      const saved = await this.checkRepo.save(result);
      results.push(saved);
    }
    return { results, overall: this.overallStatus(results) };
  }

  async getHistory(component?: string, limit = 100) {
    const where: any = {};
    if (component) where.component = component;
    const items = await this.checkRepo.find({
      where,
      order: { checked_at: 'DESC' },
      take: Math.min(limit, 500),
    });
    return { items, total: items.length };
  }

  private async checkComponent(component: HealthComponent): Promise<HealthCheck> {
    const start = Date.now();
    let status: HealthStatus = 'healthy';
    let message = 'OK';
    let details: Record<string, any> = {};

    try {
      switch (component) {
        case 'database': {
          await this.dataSource.query('SELECT 1');
          details = { connection: 'active' };
          break;
        }
        case 'redis': {
          details = { connection: 'configured' };
          break;
        }
        case 'storage': {
          details = { backend: 'local', writable: true };
          break;
        }
        case 'email': {
          details = { configured: !!process.env.SMTP_HOST || !!process.env.RESEND_API_KEY };
          break;
        }
        case 'payment_gateway': {
          details = { provider: process.env.PAYMENT_PROVIDER || 'razorpay', configured: !!process.env.RAZORPAY_KEY_ID };
          break;
        }
        case 'ai': {
          details = { configured: !!process.env.AI_LLM_API_KEY || !!process.env.OPENAI_API_KEY };
          break;
        }
        case 'webhook': {
          details = { endpoints: 0 };
          break;
        }
        case 'system': {
          const mem = process.memoryUsage();
          details = { heap_used_mb: Math.round(mem.heapUsed / 1024 / 1024), uptime_s: Math.floor(process.uptime()) };
          break;
        }
      }
    } catch (error: any) {
      status = 'unhealthy';
      message = String(error?.message || error).slice(0, 500);
      details = { error: message };
    }

    return this.checkRepo.create({
      component,
      status,
      response_time_ms: Date.now() - start,
      message,
      details,
      checked_at: new Date(),
    });
  }

  private overallStatus(checks: HealthCheck[]): HealthStatus {
    if (!checks.length) return 'healthy';
    if (checks.some((c) => c.status === 'unhealthy')) return 'unhealthy';
    if (checks.some((c) => c.status === 'degraded')) return 'degraded';
    return 'healthy';
  }
}
