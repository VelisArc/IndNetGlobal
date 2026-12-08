import {
  Injectable,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiKey } from './entities/api-key.entity';
import { randomBytes, createHash } from 'crypto';

export type ApiKeyStatus = 'active' | 'revoked' | 'expired' | 'suspended';
export type ApiKeyScope = 'read' | 'write' | 'admin' | 'custom';
export type ApiKeyRateLimit = 'none' | 'low' | 'medium' | 'high' | 'unlimited';
export type ApiKeyWithPolicy = ApiKey & {
  rate_limit?: ApiKeyRateLimit;
  allow_ips?: string[];
  deny_ips?: string[];
  description?: string;
};

@Injectable()
export class ApiKeysExpandedService {
  private readonly hash = (data: string) =>
    createHash('sha256').update(data).digest('hex');

  constructor(
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
  ) {}

  // ============================================================
  // API KEY MANAGEMENT
  // ============================================================

  async createApiKey(
    organizationId: string,
    userId: string,
    data: {
      name: string;
      description?: string;
      expires_at?: Date;
      scopes?: string[];
      rate_limit?: ApiKeyRateLimit;
      allow_ips?: string[];
      deny_ips?: string[];
    },
  ): Promise<{
    key: string;
    key_hash: string;
    id: string;
    name: string;
    expires_at?: Date;
  }> {
    // Generate a secure random key
    const key = `ak_${randomBytes(32).toString('hex')}`;
    const keyHash = this.hash(key);

    const apiKey = this.apiKeyRepo.create({
      owner_user_id: userId,
      organization_id: organizationId,
      key_scope: 'workspace',
      name: data.name,
      template_id: 'custom',
      key_prefix: key.slice(0, 24),
      secret_hash: keyHash,
      scopes: data.scopes || ['read'],
      expires_at: data.expires_at || null,
      revoked_at: null,
      disabled_at: null,
      last_used_at: null,
    });

    await this.apiKeyRepo.save(apiKey);

    return {
      key,
      key_hash: keyHash,
      id: apiKey.id,
      name: apiKey.name,
      expires_at: apiKey.expires_at ?? undefined,
    };
  }

  private getKeyStatus(key: ApiKey): ApiKeyStatus {
    if (key.revoked_at) return 'revoked';
    if (key.disabled_at) return 'suspended';
    if (key.expires_at && new Date(key.expires_at).getTime() <= Date.now()) {
      return 'expired';
    }
    return 'active';
  }

  async listApiKeys(
    organizationId: string,
    options: {
      status?: ApiKeyStatus;
      limit?: number;
    } = {},
  ): Promise<ApiKey[]> {
    const qb = this.apiKeyRepo
      .createQueryBuilder('k')
      .where('k.organization_id = :organizationId', { organizationId });

    const now = new Date();
    if (options.status === 'revoked') {
      qb.andWhere('k.revoked_at IS NOT NULL');
    } else if (options.status === 'suspended') {
      qb.andWhere('k.revoked_at IS NULL AND k.disabled_at IS NOT NULL');
    } else if (options.status === 'expired') {
      qb.andWhere(
        'k.revoked_at IS NULL AND k.disabled_at IS NULL AND k.expires_at IS NOT NULL AND k.expires_at <= :now',
        { now },
      );
    } else if (options.status === 'active') {
      qb.andWhere(
        'k.revoked_at IS NULL AND k.disabled_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > :now)',
        { now },
      );
    }

    return qb
      .orderBy('k.created_at', 'DESC')
      .take(options.limit || 100)
      .getMany();
  }

  async getApiKey(id: string, organizationId: string): Promise<ApiKey | null> {
    return this.apiKeyRepo.findOne({
      where: { id, organization_id: organizationId },
    });
  }

  async updateApiKey(
    organizationId: string,
    keyId: string,
    updates: Partial<{
      name: string;
      description: string;
      expires_at: Date;
      scopes: string[];
      rate_limit: ApiKeyRateLimit;
      allow_ips: string[];
      deny_ips: string[];
      status: ApiKeyStatus;
    }>,
  ): Promise<ApiKey> {
    const apiKey = await this.apiKeyRepo.findOne({
      where: { id: keyId, organization_id: organizationId },
    });
    if (!apiKey) throw new NotFoundException('API key not found');

    if (updates.name !== undefined) apiKey.name = updates.name;
    if (updates.expires_at !== undefined) apiKey.expires_at = updates.expires_at;
    if (updates.scopes !== undefined) apiKey.scopes = updates.scopes;
    if (updates.status !== undefined) {
      if (updates.status === 'revoked') {
        apiKey.revoked_at = apiKey.revoked_at || new Date();
      } else if (updates.status === 'suspended') {
        apiKey.disabled_at = apiKey.disabled_at || new Date();
      } else if (updates.status === 'expired') {
        apiKey.expires_at = new Date();
      } else if (updates.status === 'active') {
        apiKey.revoked_at = null;
        apiKey.disabled_at = null;
      }
    }
    return this.apiKeyRepo.save(apiKey);
  }

  async deleteApiKey(
    organizationId: string,
    keyId: string,
  ): Promise<void> {
    const result = await this.apiKeyRepo.delete({
      id: keyId,
      organization_id: organizationId,
    });
    if (result.affected === 0) {
      throw new NotFoundException('API key not found');
    }
  }

  async revokeApiKey(
    organizationId: string,
    keyId: string,
    revokedBy: string,
  ): Promise<void> {
    const apiKey = await this.apiKeyRepo.findOne({
      where: { id: keyId, organization_id: organizationId },
    });
    if (!apiKey) throw new NotFoundException('API key not found');

    apiKey.revoked_at = new Date();
    await this.apiKeyRepo.save(apiKey);
  }

  // ============================================================
  // KEY VALIDATION & AUTH
  // ============================================================

  async validateKey(key: string): Promise<
    | { valid: false; reason: 'not_found' | 'revoked' | 'expired' | 'invalid' }
    | { valid: true; key: ApiKey }
  > {
    if (!key || !key.startsWith('ak_')) {
      return { valid: false, reason: 'invalid' };
    }

    const keyHash = this.hash(key);
    const apiKey = await this.apiKeyRepo.findOne({
      where: { secret_hash: keyHash },
    });

    if (!apiKey) {
      return { valid: false, reason: 'not_found' };
    }

    const status = this.getKeyStatus(apiKey);
    if (status !== 'active') {
      return { valid: false, reason: status === 'revoked' ? 'revoked' : 'expired' };
    }

    if (apiKey.expires_at && apiKey.expires_at < new Date()) {
      return { valid: false, reason: 'expired' };
    }

    // Update usage stats
    apiKey.last_used_at = new Date();
    await this.apiKeyRepo.save(apiKey);

    return { valid: true, key: apiKey };
  }

  // ============================================================
  // RATE LIMITING FOR API KEYS
  // ============================================================

  async checkApiKeyRateLimit(
    key: ApiKeyWithPolicy,
    requestSize: number = 1,
  ): Promise<{
    allowed: boolean;
    remaining: number;
    resetAt: Date;
  }> {
    const rateLimitMap: Record<ApiKeyRateLimit, { max: number; windowMs: number }> = {
      none: { max: 1, windowMs: 60000 },
      low: { max: 100, windowMs: 60000 },
      medium: { max: 1000, windowMs: 60000 },
      high: { max: 10000, windowMs: 60000 },
      unlimited: { max: 1000000, windowMs: 60000 },
    };

    const limit = rateLimitMap[key.rate_limit || 'medium'];
    // In a real implementation, this would use Redis or a similar store
    // For now, we'll just return allowed for demonstration
    return {
      allowed: true,
      remaining: limit.max - requestSize,
      resetAt: new Date(Date.now() + limit.windowMs),
    };
  }

  // ============================================================
  // IP RESTRICTIONS
  // ============================================================

  async checkIpRestrictions(
    key: ApiKeyWithPolicy,
    clientIp: string,
  ): Promise<{ allowed: boolean; reason?: string }> {
    // If deny list has entries, the IP must NOT be in it
    if (key.deny_ips && key.deny_ips.length > 0) {
      if (key.deny_ips.includes(clientIp)) {
        return { allowed: false, reason: 'IP blocked by deny list' };
      }
    }

    // If allow list has entries, the IP MUST be in it
    if (key.allow_ips && key.allow_ips.length > 0) {
      if (!key.allow_ips.includes(clientIp)) {
        return { allowed: false, reason: 'IP not in allow list' };
      }
    }

    return { allowed: true };
  }

  // ============================================================
  // SCOPING & PERMISSIONS
  // ============================================================

  async checkPermission(
    key: ApiKey,
    permission: string,
  ): Promise<boolean> {
    if (!key.scopes) return false;

    if (key.scopes.includes('*')) return true;
    if (key.scopes.includes('admin')) return true;

    return key.scopes.includes(permission);
  }

  async canAccessResource(
    key: ApiKey,
    resource: string,
    method: string,
  ): Promise<boolean> {
    const permission = `${method.toUpperCase()}:${resource}`;
    return this.checkPermission(key, permission);
  }

  // ============================================================
  // USAGE ANALYTICS
  // ============================================================

  async getUsageStats(
    organizationId: string,
    options: {
      keyId?: string;
      days?: number;
    } = {},
  ): Promise<{
    total_keys: number;
    active_keys: number;
    expired_keys: number;
    revoked_keys: number;
    total_usage: number;
    top_keys: Array<{ keyId: string; name: string; usage: number }>;
  }> {
    const now = new Date();
    const baseQb = () =>
      this.apiKeyRepo
        .createQueryBuilder('k')
        .where('k.organization_id = :organizationId', { organizationId });

    const [totalKeys, activeKeys, expiredKeys, revokedKeys] = await Promise.all([
      baseQb().andWhere('k.revoked_at IS NULL').getCount(),
      baseQb()
        .andWhere(
          'k.revoked_at IS NULL AND k.disabled_at IS NULL AND (k.expires_at IS NULL OR k.expires_at > :now)',
          { now },
        )
        .getCount(),
      baseQb()
        .andWhere(
          'k.revoked_at IS NULL AND k.disabled_at IS NULL AND k.expires_at IS NOT NULL AND k.expires_at <= :now',
          { now },
        )
        .getCount(),
      baseQb().andWhere('k.revoked_at IS NOT NULL').getCount(),
    ]);

    // Get top used keys
    const keys = await this.apiKeyRepo.find({
      where: { organization_id: organizationId },
      order: { last_used_at: 'DESC', created_at: 'DESC' },
      take: 10,
    });

    return {
      total_keys: totalKeys,
      active_keys: activeKeys,
      expired_keys: expiredKeys,
      revoked_keys: revokedKeys,
      total_usage: keys.reduce((sum, k) => sum + (k.last_used_at ? 1 : 0), 0),
      top_keys: keys.map((k) => ({
        keyId: k.id,
        name: k.name,
        usage: k.last_used_at ? 1 : 0,
      })),
    };
  }

  // ============================================================
  // AUDIT & SECURITY
  // ============================================================

  async rotateKey(
    organizationId: string,
    keyId: string,
    userId: string,
    newData: Partial<{
      name: string;
      description: string;
      expires_at: Date;
      scopes: string[];
    }>,
  ): Promise<{
    old_key_revoked: boolean;
    new_key: string;
    new_key_id: string;
  }> {
    const oldKey = await this.apiKeyRepo.findOne({
      where: { id: keyId, organization_id: organizationId },
    });
    if (!oldKey) throw new NotFoundException('API key not found');

    // Create new key
    const newKeyName = newData.name || `${oldKey.name} (rotated)`;
    const result = await this.createApiKey(
      organizationId,
      userId,
      {
        name: newKeyName,
        description: newData.description,
        expires_at: newData.expires_at || oldKey.expires_at || undefined,
        scopes: newData.scopes || oldKey.scopes,
      },
    );

    // Revoke old key
    oldKey.revoked_at = new Date();
    await this.apiKeyRepo.save(oldKey);

    return {
      old_key_revoked: true,
      new_key: result.key,
      new_key_id: result.id,
    };
  }

  async enableApiKey(
    organizationId: string,
    keyId: string,
  ): Promise<ApiKey> {
    return this.updateApiKey(organizationId, keyId, { status: 'active' });
  }

  async suspendApiKey(
    organizationId: string,
    keyId: string,
  ): Promise<ApiKey> {
    return this.updateApiKey(organizationId, keyId, { status: 'suspended' });
  }
}