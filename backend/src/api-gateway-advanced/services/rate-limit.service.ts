import {
  Injectable,
  Logger,
  Scope,
  Provider,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RateLimit, RateLimitScope } from '../entities/rate-limit.entity';

@Injectable({ scope: Scope.REQUEST })
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly cache = new Map<string, number>();

  constructor(
    @InjectRepository(RateLimit)
    private readonly rateLimitRepo: Repository<RateLimit>,
  ) {}

  async checkRateLimit(
    organizationId: string,
    service: string,
    endpoint: string,
    method: string,
    clientId: string,
  ): Promise<{ allowed: boolean; remaining: number; resetAt: Date; headers: Record<string, string> }> {
    const rateLimit = await this.rateLimitRepo.findOne({
      where: {
        organization_id: organizationId,
        service_name: service,
        endpoint_path: endpoint,
        http_method: method,
        active: true,
      },
    });

    if (!rateLimit) {
      return {
        allowed: true,
        remaining: Number.MAX_SAFE_INTEGER,
        resetAt: new Date(Date.now() + 60000),
        headers: {},
      };
    }

    const key = `${clientId}:${endpoint}:${method}`;
    const now = Date.now();
    const windowMs = this.getWindowMs(rateLimit.limits.window_type);

    const current = this.cache.get(key) || 0;
    const newCount = current + 1;
    this.cache.set(key, newCount);

    if (newCount > rateLimit.limits.requests_per_minute) {
      const resetAt = new Date(Math.floor(now / windowMs) * windowMs + windowMs);
      return {
        allowed: false,
        remaining: 0,
        resetAt,
        headers: {
          'X-RateLimit-Limit': rateLimit.limits.requests_per_minute.toString(),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': Math.floor(resetAt.getTime() / 1000).toString(),
          'Retry-After': Math.ceil((resetAt.getTime() - now) / 1000).toString(),
        },
      };
    }

    const resetAt = new Date(Math.floor(now / windowMs) * windowMs + windowMs);
    return {
      allowed: true,
      remaining: Math.max(0, rateLimit.limits.requests_per_minute - newCount),
      resetAt,
      headers: {
        'X-RateLimit-Limit': rateLimit.limits.requests_per_minute.toString(),
        'X-RateLimit-Remaining': Math.max(0, rateLimit.limits.requests_per_minute - newCount).toString(),
        'X-RateLimit-Reset': Math.floor(resetAt.getTime() / 1000).toString(),
      },
    };
  }

  async createRateLimit(
    organizationId: string,
    data: Partial<RateLimit>,
  ): Promise<RateLimit> {
    const rateLimit = this.rateLimitRepo.create({
      organization_id: organizationId,
      service_name: data.service_name,
      endpoint_path: data.endpoint_path,
      http_method: data.http_method,
      scope: data.scope || RateLimitScope.ENDPOINT,
      limits: data.limits || {
        requests_per_minute: 60,
        window_type: 'sliding',
      },
      active: true,
    });

    return this.rateLimitRepo.save(rateLimit);
  }

  async getRateLimits(
    organizationId: string,
    service?: string,
    page = 1,
    limit = 50,
  ): Promise<{ data: RateLimit[]; total: number }> {
    const qb = this.rateLimitRepo
      .createQueryBuilder('rl')
      .where('rl.organization_id = :orgId', { orgId: organizationId });

    if (service) qb.andWhere('rl.service_name = :service', { service });

    const [data, total] = await qb
      .orderBy('rl.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total };
  }

  async updateRateLimit(
    organizationId: string,
    id: string,
    data: Partial<RateLimit>,
  ): Promise<RateLimit> {
    const rateLimit = await this.rateLimitRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!rateLimit) {
      throw new Error('Rate limit not found');
    }

    Object.assign(rateLimit, data);
    return this.rateLimitRepo.save(rateLimit);
  }

  async deleteRateLimit(organizationId: string, id: string): Promise<void> {
    const rateLimit = await this.rateLimitRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (rateLimit) {
      await this.rateLimitRepo.remove(rateLimit);
    }
  }

  private getWindowMs(windowType: string): number {
    switch (windowType) {
      case 'fixed':
        return 60000;
      case 'sliding':
        return 1000;
      case 'exponential_backoff':
        return 1000;
      default:
        return 60000;
    }
  }
}