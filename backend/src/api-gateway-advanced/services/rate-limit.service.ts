import {
  Injectable,
  Logger,
  Scope,
  Provider,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { RateLimit, RateLimitScope } from '../entities/rate-limit.entity';
import {
  RateLimitPolicyDto,
  RateLimitScope as RateLimitPolicyScope,
  ThrottlingStrategy,
} from '../dtos/rate-limit.dto';

/**
 * Organization used when a caller does not supply one explicitly. Admin-facing
 * endpoints in this module rely on the same placeholder so that rate limit
 * policies created there stay consistent with the metrics endpoints.
 */
export const DEFAULT_ORGANIZATION_ID = 'organization-placeholder';

/** Result shape returned by every rate limit evaluation in this service. */
export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  headers: Record<string, string>;
  policy?: string;
  limit?: number;
  limited?: boolean;
}

/** Client identity used when evaluating a named rate limit policy. */
export interface RateLimitClientContext {
  client_ip?: string;
  user_id?: string;
  organization_id?: string;
}

@Injectable({ scope: Scope.REQUEST })
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly cache = new Map<string, number>();

  constructor(
    @InjectRepository(RateLimit)
    private readonly rateLimitRepo: Repository<RateLimit>,
  ) {}

  /**
   * Namespaced prefix applied to the service_name of administratively managed
   * rate limit policies. Policies and per-endpoint limits share the
   * api_rate_limits table, so policies are namespaced to avoid collisions and
   * tagged through metadata.policy.
   */
  private static readonly POLICY_SERVICE_PREFIX = 'policy:';

  private policyServiceName(policyName: string): string {
    return `${RateLimitService.POLICY_SERVICE_PREFIX}${policyName}`;
  }

  private isPolicyRecord(record: RateLimit): boolean {
    return (
      record?.metadata?.policy === true ||
      (typeof record?.service_name === 'string' &&
        record.service_name.startsWith(RateLimitService.POLICY_SERVICE_PREFIX))
    );
  }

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

  // ============================================================
  // RATE LIMIT POLICY MANAGEMENT (named admin policies)
  // ============================================================

  async createPolicy(
    policy: RateLimitPolicyDto,
    organizationId: string = DEFAULT_ORGANIZATION_ID,
  ): Promise<RateLimit> {
    if (!policy || !policy.name) {
      throw new BadRequestException('Policy name is required');
    }
    this.assertValidPolicy(policy);

    const existing = await this.findPolicyRecord(organizationId, policy.name);
    if (existing) {
      throw new BadRequestException(
        `Rate limit policy '${policy.name}' already exists`,
      );
    }

    const created = this.rateLimitRepo.create(
      this.buildPolicyRecord(policy, organizationId),
    );
    const saved = await this.rateLimitRepo.save(created);
    this.logger.log(`Rate limit policy created: ${policy.name}`);

    return saved;
  }

  async listPolicies(
    organizationId: string = DEFAULT_ORGANIZATION_ID,
  ): Promise<RateLimit[]> {
    const records = await this.rateLimitRepo.find({
      where: {
        organization_id: organizationId,
        service_name: ILike(`${RateLimitService.POLICY_SERVICE_PREFIX}%`),
      },
      order: { created_at: 'ASC' },
    });

    return records.filter((record) => this.isPolicyRecord(record));
  }

  async getPolicy(
    name: string,
    organizationId: string = DEFAULT_ORGANIZATION_ID,
  ): Promise<RateLimit | null> {
    if (!name) return null;
    return this.findPolicyRecord(organizationId, name);
  }

  async updatePolicy(
    name: string,
    updates: Partial<RateLimitPolicyDto>,
    organizationId: string = DEFAULT_ORGANIZATION_ID,
  ): Promise<RateLimit> {
    const existing = await this.findPolicyRecord(organizationId, name);
    if (!existing) {
      throw new NotFoundException(`Rate limit policy '${name}' not found`);
    }

    const merged = this.mergePolicyWithRecord(existing, updates);

    if (merged.name !== name) {
      const clash = await this.findPolicyRecord(organizationId, merged.name);
      if (clash) {
        throw new BadRequestException(
          `Rate limit policy '${merged.name}' already exists`,
        );
      }
    }

    Object.assign(existing, this.buildPolicyRecord(merged, organizationId));
    const saved = await this.rateLimitRepo.save(existing);
    this.logger.log(`Rate limit policy updated: ${name}`);

    return saved;
  }

  async deletePolicy(
    name: string,
    organizationId: string = DEFAULT_ORGANIZATION_ID,
  ): Promise<void> {
    const existing = await this.findPolicyRecord(organizationId, name);
    if (!existing) {
      throw new NotFoundException(`Rate limit policy '${name}' not found`);
    }

    await this.rateLimitRepo.remove(existing);
    this.logger.log(`Rate limit policy deleted: ${name}`);
  }

  /**
   * Evaluates a named policy for a single client. Requests are tracked in the
   * same in-memory sliding window used by per-endpoint rate limits.
   */
  async checkPolicyLimit(
    policyName: string,
    client: RateLimitClientContext = {},
  ): Promise<RateLimitCheckResult> {
    const organizationId = client.organization_id || DEFAULT_ORGANIZATION_ID;
    const policy = await this.findPolicyRecord(organizationId, policyName);

    if (!policy) {
      return {
        allowed: true,
        remaining: Number.MAX_SAFE_INTEGER,
        resetAt: new Date(Date.now() + 60000),
        headers: {},
        policy: policyName,
        limited: false,
      };
    }

    if (!policy.active) {
      return {
        allowed: true,
        remaining: Number.MAX_SAFE_INTEGER,
        resetAt: new Date(Date.now() + 60000),
        headers: {
          'X-RateLimit-Policy': policyName,
        },
        policy: policyName,
        limited: false,
      };
    }

    const limit = policy.limits?.requests_per_minute || 60;
    const windowMs = this.getWindowMs(policy.limits?.window_type);
    const clientKey = client.client_ip || client.user_id || 'anonymous';
    const key = `${organizationId}:${policyName}:${clientKey}`;
    const now = Date.now();

    const current = this.cache.get(key) || 0;
    const newCount = current + 1;
    this.cache.set(key, newCount);

    const resetAt = new Date(
      Math.floor(now / windowMs) * windowMs + windowMs,
    );
    const headers: Record<string, string> = {
      'X-RateLimit-Limit': limit.toString(),
      'X-RateLimit-Remaining': Math.max(0, limit - newCount).toString(),
      'X-RateLimit-Reset': Math.floor(resetAt.getTime() / 1000).toString(),
      'X-RateLimit-Policy': policyName,
    };

    if (newCount > limit) {
      headers['Retry-After'] = Math.ceil(
        (resetAt.getTime() - now) / 1000,
      ).toString();

      return {
        allowed: false,
        remaining: 0,
        resetAt,
        headers,
        policy: policyName,
        limit,
        limited: true,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - newCount),
      resetAt,
      headers,
      policy: policyName,
      limit,
      limited: false,
    };
  }

  async getRateLimitMetrics(
    organizationId: string,
    daysBack: number = 7,
  ): Promise<{
    organization_id: string;
    period_days: number;
    generated_at: string;
    total_rate_limits: number;
    active_rate_limits: number;
    inactive_rate_limits: number;
    policies: { total: number; active: number };
    by_scope: Record<string, number>;
    by_service: Record<string, number>;
    total_requests_per_minute: number;
    average_requests_per_minute: number;
    strictest_policy: { name: string; requests_per_minute: number } | null;
    created_in_period: number;
  }> {
    const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);
    const records = await this.rateLimitRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'ASC' },
    });

    const byScope: Record<string, number> = {};
    const byService: Record<string, number> = {};
    const policies = records.filter((record) => this.isPolicyRecord(record));
    const endpoints = records.filter((record) => !this.isPolicyRecord(record));
    let totalRequestsPerMinute = 0;
    let createdInPeriod = 0;
    let strictest: { name: string; requests_per_minute: number } | null = null;

    for (const record of records) {
      const scope = record.scope || RateLimitScope.ENDPOINT;
      byScope[scope] = (byScope[scope] || 0) + 1;

      const service = record.service_name || 'unknown';
      byService[service] = (byService[service] || 0) + 1;

      const perMinute = record.limits?.requests_per_minute || 0;
      totalRequestsPerMinute += perMinute;

      if (record.created_at && new Date(record.created_at) >= since) {
        createdInPeriod += 1;
      }

      if (
        this.isPolicyRecord(record) &&
        perMinute > 0 &&
        (!strictest || perMinute < strictest.requests_per_minute)
      ) {
        strictest = {
          name: record.metadata?.policy_name || record.service_name,
          requests_per_minute: perMinute,
        };
      }
    }

    return {
      organization_id: organizationId,
      period_days: daysBack,
      generated_at: new Date().toISOString(),
      total_rate_limits: records.length,
      active_rate_limits: records.filter((record) => record.active).length,
      inactive_rate_limits: records.filter((record) => !record.active).length,
      policies: {
        total: policies.length,
        active: policies.filter((record) => record.active).length,
      },
      by_scope: byScope,
      by_service: byService,
      total_requests_per_minute: totalRequestsPerMinute,
      average_requests_per_minute:
        endpoints.length > 0
          ? Math.round(totalRequestsPerMinute / endpoints.length)
          : 0,
      strictest_policy: strictest,
      created_in_period: createdInPeriod,
    };
  }

  // ============================================================
  // POLICY HELPERS
  // ============================================================

  private async findPolicyRecord(
    organizationId: string,
    policyName: string,
  ): Promise<RateLimit | null> {
    const records = await this.rateLimitRepo.find({
      where: {
        organization_id: organizationId,
        service_name: this.policyServiceName(policyName),
      },
    });

    return records.find((record) => this.isPolicyRecord(record)) || null;
  }

  private assertValidPolicy(policy: RateLimitPolicyDto): void {
    if (policy.name && policy.name.length > 100) {
      throw new BadRequestException(
        'Policy name must be 100 characters or fewer',
      );
    }

    if (policy.maxRequests !== undefined && policy.maxRequests < 1) {
      throw new BadRequestException('maxRequests must be at least 1');
    }

    if (policy.windowSeconds !== undefined && policy.windowSeconds < 1) {
      throw new BadRequestException('windowSeconds must be at least 1');
    }
  }

  private mergePolicyWithRecord(
    record: RateLimit,
    updates: Partial<RateLimitPolicyDto>,
  ): RateLimitPolicyDto {
    return {
      name: record.metadata?.policy_name || record.service_name,
      description: record.description || undefined,
      maxRequests: record.metadata?.max_requests ?? 60,
      windowSeconds: record.metadata?.window_seconds ?? 60,
      scope: (record.metadata?.scope ??
        record.scope) as RateLimitPolicyScope,
      strategy: record.metadata?.strategy,
      burstCapacity: record.limits?.burst_capacity,
      isEnabled: record.active,
      methods: record.metadata?.methods || [],
      paths: record.metadata?.paths || [],
      bypassOnAdmin: record.metadata?.bypass_on_admin || false,
      ...updates,
    };
  }

  private buildPolicyRecord(
    policy: RateLimitPolicyDto,
    organizationId: string,
  ): Partial<RateLimit> {
    return {
      organization_id: organizationId,
      service_name: this.policyServiceName(policy.name),
      endpoint_path:
        policy.paths && policy.paths.length > 0 ? policy.paths[0] : null,
      http_method:
        policy.methods && policy.methods.length > 0 ? policy.methods[0] : null,
      scope: this.mapPolicyScope(policy.scope),
      limits: {
        requests_per_minute: this.toRequestsPerMinute(
          policy.maxRequests,
          policy.windowSeconds,
        ),
        window_type: this.mapStrategyToWindow(policy.strategy),
        burst_capacity: policy.burstCapacity,
      },
      active: policy.isEnabled ?? true,
      description: policy.description ?? null,
      metadata: {
        policy: true,
        policy_name: policy.name,
        max_requests: policy.maxRequests,
        window_seconds: policy.windowSeconds,
        scope: policy.scope,
        strategy: policy.strategy || ThrottlingStrategy.SLIDING_WINDOW,
        methods: policy.methods || [],
        paths: policy.paths || [],
        bypass_on_admin: policy.bypassOnAdmin || false,
      },
    };
  }

  private mapPolicyScope(scope: RateLimitPolicyScope): RateLimitScope {
    switch (scope) {
      case RateLimitPolicyScope.USER:
        return RateLimitScope.USER;
      case RateLimitPolicyScope.IP:
        return RateLimitScope.IP;
      case RateLimitPolicyScope.GLOBAL:
        return RateLimitScope.GLOBAL;
      case RateLimitPolicyScope.ORGANIZATION:
      default:
        return RateLimitScope.ORGANIZATION;
    }
  }

  private mapStrategyToWindow(
    strategy?: ThrottlingStrategy,
  ): 'fixed' | 'sliding' | 'exponential_backoff' | string {
    return strategy === ThrottlingStrategy.FIXED_WINDOW ? 'fixed' : 'sliding';
  }

  private toRequestsPerMinute(
    maxRequests: number,
    windowSeconds: number,
  ): number {
    const requests = maxRequests || 60;
    const window = windowSeconds || 60;
    if (window <= 0) {
      return requests;
    }
    return Math.max(1, Math.round((requests * 60) / window));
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