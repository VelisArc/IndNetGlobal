import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { LessThanOrEqual, Repository } from 'typeorm';
import { ApiKey, ApiKeyStatus, ApiKeyType } from '../entities/api-key.entity';
import { ApiSubscription, ApiSubscriptionStatus } from '../entities/api-subscription.entity';

export interface KeyGenerationResult {
  key: ApiKey;
  plainKey: string;
  hint: string;
}

export interface CreateApiKeyOptions {
  name?: string;
  keyName?: string;
  type?: ApiKeyType;
  createdBy?: string;
  scopes?: string[];
  allowedIps?: string[];
  allowedOrigins?: string[];
  rateLimitOverride?: { requests: number; window_seconds: number };
  quotaOverride?: Record<string, number>;
  expiresAt?: Date;
  rotationEnabled?: boolean;
  rotationIntervalDays?: number;
  metadata?: Record<string, any>;
}

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);

  constructor(
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(ApiSubscription)
    private readonly subscriptionRepo: Repository<ApiSubscription>,
  ) {}

  async createKey(subscriptionId: string, data: CreateApiKeyOptions = {}): Promise<KeyGenerationResult> {
    const subscription = await this.subscriptionRepo.findOne({ where: { id: subscriptionId } });
    if (!subscription) throw new Error('Subscription not found');
    if (![ApiSubscriptionStatus.ACTIVE, ApiSubscriptionStatus.TRIAL].includes(subscription.status)) {
      throw new Error('Subscription is not active');
    }

    const type = data.type ?? ApiKeyType.CLIENT;
    const { plainKey, prefix, keyHash, hint } = this.generateKey(type);
    const metadata = {
      ...(data.metadata ?? {}),
      rotation_enabled: data.rotationEnabled ?? false,
      rotation_interval_days: data.rotationIntervalDays ?? 90,
      next_rotation_at: data.rotationEnabled
        ? new Date(Date.now() + (data.rotationIntervalDays ?? 90) * 86_400_000).toISOString()
        : null,
    };
    const key = await this.apiKeyRepo.save(this.apiKeyRepo.create({
      organization_id: subscription.organization_id,
      api_product_id: subscription.api_product_id,
      subscription_id: subscription.id,
      name: data.name ?? data.keyName ?? 'Default Key',
      prefix,
      key_hash: keyHash,
      last_four: plainKey.slice(-4),
      type,
      status: ApiKeyStatus.ACTIVE,
      created_by: data.createdBy,
      expires_at: data.expiresAt,
      scopes: data.scopes ?? [],
      allowed_ips: data.allowedIps ?? subscription.allowed_ips ?? [],
      allowed_origins: data.allowedOrigins ?? [],
      rate_limit_override: data.rateLimitOverride,
      quota_override: data.quotaOverride,
      metadata,
      total_requests: 0,
      total_errors: 0,
      avg_response_time_ms: 0,
    }));

    return { key, plainKey, hint };
  }

  private generateKey(type: ApiKeyType): { plainKey: string; prefix: string; keyHash: string; hint: string } {
    const prefixes: Record<ApiKeyType, string> = {
      [ApiKeyType.CLIENT]: 'indnet_live_',
      [ApiKeyType.SERVER]: 'indnet_srv_',
      [ApiKeyType.PERSONAL]: 'indnet_pat_',
      [ApiKeyType.WEBHOOK]: 'indnet_wh_',
      [ApiKeyType.PARTNER]: 'indnet_partner_',
    };
    const prefix = prefixes[type];
    const plainKey = `${prefix}${randomBytes(32).toString('hex')}`;
    return {
      plainKey,
      prefix,
      keyHash: this.hashKey(plainKey),
      hint: `${plainKey.slice(0, 8)}...${plainKey.slice(-4)}`,
    };
  }

  private hashKey(key: string): string {
    return createHash('sha256').update(key, 'utf8').digest('hex');
  }

  private verifyKey(plainKey: string, storedHash: string): boolean {
    const actual = Buffer.from(this.hashKey(plainKey), 'hex');
    const expected = Buffer.from(storedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  async getKey(id: string, organizationId?: string): Promise<ApiKey | null> {
    return this.apiKeyRepo.findOne({
      where: { id, ...(organizationId ? { organization_id: organizationId } : {}) },
      relations: ['subscription', 'organization', 'creator', 'revoker'],
    });
  }

  async getKeyByPrefix(prefix: string): Promise<ApiKey | null> {
    return this.apiKeyRepo.findOne({ where: { prefix }, relations: ['subscription', 'organization'] });
  }

  async getKeys(subscriptionId: string): Promise<ApiKey[]> {
    return this.apiKeyRepo.find({ where: { subscription_id: subscriptionId }, order: { created_at: 'DESC' } });
  }

  async getKeysByOrganization(organizationId: string, filters?: { status?: ApiKeyStatus; type?: ApiKeyType }): Promise<ApiKey[]> {
    return this.apiKeyRepo.find({
      where: {
        organization_id: organizationId,
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.type ? { type: filters.type } : {}),
      },
      relations: ['subscription', 'creator', 'revoker'],
      order: { created_at: 'DESC' },
    });
  }

  async validateKey(
    keyPrefix: string,
    plainKey: string,
    context?: { ip?: string; origin?: string; scopes?: string[] },
  ): Promise<{ valid: boolean; key?: ApiKey; subscription?: ApiSubscription; error?: string }> {
    const key = await this.getKeyByPrefix(keyPrefix);
    if (!key) return { valid: false, error: 'Invalid key prefix' };
    if (key.status !== ApiKeyStatus.ACTIVE) return { valid: false, error: `Key is ${key.status}` };
    if (key.expires_at && key.expires_at.getTime() <= Date.now()) {
      key.status = ApiKeyStatus.EXPIRED;
      await this.apiKeyRepo.save(key);
      return { valid: false, error: 'Key has expired' };
    }
    if (!this.verifyKey(plainKey, key.key_hash)) return { valid: false, error: 'Invalid key' };
    if (key.allowed_ips?.length && (!context?.ip || !key.allowed_ips.includes(context.ip))) {
      return { valid: false, error: 'Client IP is not allowed' };
    }
    if (key.allowed_origins?.length && (!context?.origin || !key.allowed_origins.includes(context.origin))) {
      return { valid: false, error: 'Request origin is not allowed' };
    }
    if (context?.scopes?.length && !context.scopes.every((scope) => key.scopes?.includes(scope))) {
      return { valid: false, error: 'Key does not grant the requested scopes' };
    }

    const subscription = key.subscription ?? await this.subscriptionRepo.findOne({ where: { id: key.subscription_id } });
    if (!subscription || ![ApiSubscriptionStatus.ACTIVE, ApiSubscriptionStatus.TRIAL].includes(subscription.status)) {
      return { valid: false, error: 'Subscription is not active' };
    }
    if (subscription.current_period_end && subscription.current_period_end.getTime() < Date.now()) {
      return { valid: false, error: 'Subscription period has expired' };
    }

    key.last_used_at = new Date();
    key.total_requests = Number(key.total_requests || 0) + 1;
    await this.apiKeyRepo.save(key);
    return { valid: true, key, subscription };
  }

  async updateKey(id: string, data: Partial<ApiKey>, organizationId?: string): Promise<ApiKey | null> {
    const key = await this.getKey(id, organizationId);
    if (!key) return null;
    const editable: (keyof ApiKey)[] = [
      'name', 'scopes', 'allowed_ips', 'allowed_origins', 'rate_limit_override', 'quota_override', 'expires_at', 'metadata',
    ];
    for (const field of editable) {
      if (data[field] !== undefined) (key as any)[field] = data[field];
    }
    return this.apiKeyRepo.save(key);
  }

  async revokeKey(id: string, revokerId: string, reason: string, organizationId?: string): Promise<ApiKey | null> {
    const key = await this.getKey(id, organizationId);
    if (!key) return null;
    if (key.status === ApiKeyStatus.REVOKED) return key;
    key.status = ApiKeyStatus.REVOKED;
    key.revoked_by = revokerId;
    key.revoked_at = new Date();
    key.revocation_reason = reason;
    return this.apiKeyRepo.save(key);
  }

  async rotateKey(id: string, organizationId?: string): Promise<KeyGenerationResult> {
    const oldKey = await this.getKey(id, organizationId);
    if (!oldKey) throw new Error('Key not found');
    if (oldKey.metadata?.rotation_enabled !== true) throw new Error('Key rotation is not enabled for this key');
    const subscription = oldKey.subscription ?? await this.subscriptionRepo.findOne({ where: { id: oldKey.subscription_id } });
    if (!subscription) throw new Error('Subscription not found');

    const replacement = await this.createKey(subscription.id, {
      name: oldKey.name,
      type: oldKey.type,
      createdBy: oldKey.created_by,
      scopes: oldKey.scopes,
      allowedIps: oldKey.allowed_ips,
      allowedOrigins: oldKey.allowed_origins,
      rateLimitOverride: oldKey.rate_limit_override,
      quotaOverride: oldKey.quota_override,
      expiresAt: oldKey.expires_at,
      rotationEnabled: true,
      rotationIntervalDays: Number(oldKey.metadata.rotation_interval_days) || 90,
      metadata: { ...oldKey.metadata, rotated_from: oldKey.id },
    });
    oldKey.status = ApiKeyStatus.REVOKED;
    oldKey.revoked_at = new Date();
    oldKey.revocation_reason = `Rotated to ${replacement.key.id}`;
    await this.apiKeyRepo.save(oldKey);
    return replacement;
  }

  async checkKeyRotation(): Promise<number> {
    const activeKeys = await this.apiKeyRepo.find({ where: { status: ApiKeyStatus.ACTIVE } });
    const due = activeKeys.filter((key) => {
      const nextRotation = key.metadata?.next_rotation_at;
      return key.metadata?.rotation_enabled === true && nextRotation && new Date(nextRotation).getTime() <= Date.now();
    });
    let rotated = 0;
    for (const key of due) {
      try {
        await this.rotateKey(key.id, key.organization_id);
        rotated++;
      } catch (error) {
        this.logger.error(`Failed to rotate key ${key.id}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return rotated;
  }

  async getKeyStats(subscriptionId?: string, organizationId?: string): Promise<{
    totalKeys: number;
    activeKeys: number;
    revokedKeys: number;
    expiredKeys: number;
    expiringSoon: number;
    totalUsage: number;
    keysByType: Record<string, number>;
  }> {
    const keys = await this.apiKeyRepo.find({
      where: {
        ...(subscriptionId ? { subscription_id: subscriptionId } : {}),
        ...(organizationId ? { organization_id: organizationId } : {}),
      },
    });
    const soon = Date.now() + 30 * 86_400_000;
    return {
      totalKeys: keys.length,
      activeKeys: keys.filter((key) => key.status === ApiKeyStatus.ACTIVE).length,
      revokedKeys: keys.filter((key) => key.status === ApiKeyStatus.REVOKED).length,
      expiredKeys: keys.filter((key) => key.status === ApiKeyStatus.EXPIRED || (key.expires_at && key.expires_at.getTime() <= Date.now())).length,
      expiringSoon: keys.filter((key) => key.expires_at && key.expires_at.getTime() > Date.now() && key.expires_at.getTime() <= soon).length,
      totalUsage: keys.reduce((sum, key) => sum + Number(key.total_requests || 0), 0),
      keysByType: keys.reduce((counts, key) => ({ ...counts, [key.type]: (counts[key.type] ?? 0) + 1 }), {} as Record<string, number>),
    };
  }
}
