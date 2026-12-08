import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

interface RateLimitRule {
  identifier: string;
  limit: number;
  windowMs: number;
  scope: 'global' | 'tenant' | 'connection' | 'endpoint' | 'ip';
  keyPrefix: string;
}

export interface RateLimitStatus {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  total: number;
  used: number;
}

interface ThrottleConfig {
  rules: RateLimitRule[];
  defaultLimit: number;
  defaultWindowMs: number;
  storage: 'memory' | 'redis';
}

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly rules: Map<string, RateLimitRule> = new Map();
  private readonly counters: Map<string, { count: number; resetAt: number }> = new Map();
  private readonly config: ThrottleConfig;

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.config = {
      rules: [],
      defaultLimit: configService.get('RATE_LIMIT_DEFAULT') || 100,
      defaultWindowMs: configService.get('RATE_LIMIT_WINDOW_MS') || 60000,
      storage: (configService.get('RATE_LIMIT_STORAGE') as any) || 'memory',
    };

    this.initializeDefaultRules();
  }

  private initializeDefaultRules(): void {
    const defaultRules: RateLimitRule[] = [
      { identifier: 'api_global', limit: 10000, windowMs: 60000, scope: 'global', keyPrefix: 'rl:global' },
      { identifier: 'api_tenant', limit: 1000, windowMs: 60000, scope: 'tenant', keyPrefix: 'rl:tenant' },
      { identifier: 'api_connection', limit: 100, windowMs: 60000, scope: 'connection', keyPrefix: 'rl:conn' },
      { identifier: 'webhook_delivery', limit: 50, windowMs: 60000, scope: 'endpoint', keyPrefix: 'rl:webhook' },
      { identifier: 'sync_job', limit: 10, windowMs: 60000, scope: 'connection', keyPrefix: 'rl:sync' },
      { identifier: 'auth_login', limit: 5, windowMs: 300000, scope: 'ip', keyPrefix: 'rl:auth' },
      { identifier: 'file_upload', limit: 20, windowMs: 3600000, scope: 'tenant', keyPrefix: 'rl:upload' },
      { identifier: 'report_generation', limit: 5, windowMs: 3600000, scope: 'tenant', keyPrefix: 'rl:report' },
    ];

    for (const rule of defaultRules) {
      this.rules.set(rule.identifier, rule);
    }
  }

  async checkLimit(identifier: string, key: string, cost: number = 1): Promise<RateLimitStatus> {
    const rule = this.rules.get(identifier);
    if (!rule) {
      return this.checkDefaultLimit(key, cost);
    }

    const fullKey = `${rule.keyPrefix}:${key}`;
    const now = Date.now();
    const windowStart = now - rule.windowMs;

    let counter = this.counters.get(fullKey);
    if (!counter || counter.resetAt < now) {
      counter = { count: 0, resetAt: now + rule.windowMs };
      this.counters.set(fullKey, counter);
    }

    const newCount = counter.count + cost;
    const allowed = newCount <= rule.limit;
    const remaining = Math.max(0, rule.limit - newCount);

    if (allowed) {
      counter.count = newCount;
    }

    const status: RateLimitStatus = {
      allowed,
      remaining,
      resetAt: new Date(counter.resetAt),
      total: rule.limit,
      used: counter.count,
    };

    if (!allowed) {
      await this.eventEmitter.emitAsync('rate_limit.exceeded', {
        identifier,
        key,
        rule,
        status,
        timestamp: new Date(),
      });
    }

    return status;
  }

  private checkDefaultLimit(key: string, cost: number): RateLimitStatus {
    const fullKey = `rl:default:${key}`;
    const now = Date.now();

    let counter = this.counters.get(fullKey);
    if (!counter || counter.resetAt < now) {
      counter = { count: 0, resetAt: now + this.config.defaultWindowMs };
      this.counters.set(fullKey, counter);
    }

    const newCount = counter.count + cost;
    const allowed = newCount <= this.config.defaultLimit;
    const remaining = Math.max(0, this.config.defaultLimit - newCount);

    if (allowed) {
      counter.count = newCount;
    }

    return {
      allowed,
      remaining,
      resetAt: new Date(counter.resetAt),
      total: this.config.defaultLimit,
      used: counter.count,
    };
  }

  async consume(identifier: string, key: string, cost: number = 1): Promise<RateLimitStatus> {
    const status = await this.checkLimit(identifier, key, cost);
    if (!status.allowed) {
      throw new Error(`Rate limit exceeded for ${identifier}:${key}. Retry after ${status.resetAt.toISOString()}`);
    }
    return status;
  }

  async getStatus(identifier: string, key: string): Promise<RateLimitStatus | null> {
    const rule = this.rules.get(identifier);
    if (!rule) return null;

    const fullKey = `${rule.keyPrefix}:${key}`;
    const counter = this.counters.get(fullKey);
    if (!counter) return null;

    return {
      allowed: counter.count < rule.limit,
      remaining: Math.max(0, rule.limit - counter.count),
      resetAt: new Date(counter.resetAt),
      total: rule.limit,
      used: counter.count,
    };
  }

  async resetLimit(identifier: string, key: string): Promise<void> {
    const rule = this.rules.get(identifier);
    if (!rule) return;

    const fullKey = `${rule.keyPrefix}:${key}`;
    this.counters.delete(fullKey);
  }

  async addRule(rule: RateLimitRule): Promise<void> {
    this.rules.set(rule.identifier, rule);
    this.logger.log(`Added rate limit rule: ${rule.identifier}`);
  }

  async removeRule(identifier: string): Promise<void> {
    const rule = this.rules.get(identifier);
    if (rule) {
      const prefix = rule.keyPrefix;
      for (const key of this.counters.keys()) {
        if (key.startsWith(prefix)) {
          this.counters.delete(key);
        }
      }
      this.rules.delete(identifier);
      this.logger.log(`Removed rate limit rule: ${identifier}`);
    }
  }

  getRules(): RateLimitRule[] {
    return Array.from(this.rules.values());
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async cleanupExpiredCounters(): Promise<void> {
    const now = Date.now();
    let cleaned = 0;
    for (const [key, counter] of this.counters.entries()) {
      if (counter.resetAt < now) {
        this.counters.delete(key);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      this.logger.debug(`Cleaned up ${cleaned} expired rate limit counters`);
    }
  }

  async getStats(): Promise<any> {
    const now = Date.now();
    let activeCounters = 0;
    let totalRequests = 0;

    for (const counter of this.counters.values()) {
      if (counter.resetAt > now) {
        activeCounters++;
        totalRequests += counter.count;
      }
    }

    return {
      activeRules: this.rules.size,
      activeCounters,
      totalTrackedRequests: totalRequests,
      rules: Array.from(this.rules.values()).map(r => ({
        identifier: r.identifier,
        limit: r.limit,
        windowMs: r.windowMs,
        scope: r.scope,
      })),
    };
  }

  async createTenantLimit(tenantId: string, limit: number, windowMs: number): Promise<void> {
    await this.addRule({
      identifier: `tenant:${tenantId}`,
      limit,
      windowMs,
      scope: 'tenant',
      keyPrefix: `rl:tenant:${tenantId}`,
    });
  }

  async createConnectionLimit(connectionId: string, limit: number, windowMs: number): Promise<void> {
    await this.addRule({
      identifier: `connection:${connectionId}`,
      limit,
      windowMs,
      scope: 'connection',
      keyPrefix: `rl:conn:${connectionId}`,
    });
  }
}