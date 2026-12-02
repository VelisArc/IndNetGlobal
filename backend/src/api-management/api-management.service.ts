import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import {
  ApiManagementKey,
  ApiKeyStatus,
} from './entities/api.entity';
import {
  ApiVersion,
  ApiVersionStatus,
} from './entities/api.entity';
import {
  ApiDoc,
} from './entities/api.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ApiManagementService {
  constructor(
    @InjectRepository(ApiManagementKey)
    private readonly apiKeyRepo: Repository<ApiManagementKey>,
    @InjectRepository(ApiVersion)
    private readonly apiVersionRepo: Repository<ApiVersion>,
    @InjectRepository(ApiDoc)
    private readonly apiDocRepo: Repository<ApiDoc>,
    private readonly auditService: AuditService,
  ) {}

  // ---------------------------------------------------------------- API keys

  async listApiKeys(orgId: string): Promise<ApiManagementKey[]> {
    return this.apiKeyRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createApiKey(
    actor: { id: string; organization_id: string },
    body: {
      name: string;
      scopes?: string[];
      allowed_ips?: string[];
      rate_limit_per_minute?: number;
      expires_at?: string;
    },
  ): Promise<{ key: ApiManagementKey; secret: string }> {
    const orgId = actor.organization_id;
    const prefix = `ind_${orgId.slice(0, 8)}_`;
    const secret = crypto.randomBytes(32).toString('base64url');
    const keyHash = crypto.createHash('sha256').update(secret).digest('hex');

    const key = this.apiKeyRepo.create({
      organization_id: orgId,
      name: body.name,
      key_prefix: prefix,
      key_hash: keyHash,
      key_secret_encrypted: secret,
      scopes: body.scopes ?? ['read'],
      allowed_ips: body.allowed_ips ?? [],
      rate_limit_per_minute: body.rate_limit_per_minute ?? 120,
      status: 'active',
      created_by: actor.id,
    });
    const saved = await this.apiKeyRepo.save(key);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'api.key_create',
      resource_type: 'api_management_key',
      resource_id: saved.id,
      metadata: { name: saved.name, scopes: saved.scopes },
    });

    return { key: saved, secret };
  }

  async revokeApiKey(
    actor: { id: string; organization_id: string },
    keyId: string,
  ): Promise<{ revoked: boolean }> {
    const orgId = actor.organization_id;
    const key = await this.apiKeyRepo.findOne({
      where: { id: keyId, organization_id: orgId },
    });
    if (!key) throw new NotFoundException('API key not found');
    key.status = 'revoked';
    await this.apiKeyRepo.save(key);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'api.key_revoke',
      resource_type: 'api_management_key',
      resource_id: key.id,
    });

    return { revoked: true };
  }

  async rotateApiKey(
    actor: { id: string; organization_id: string },
    keyId: string,
  ): Promise<{ key: ApiManagementKey; secret: string }> {
    const orgId = actor.organization_id;
    const key = await this.apiKeyRepo.findOne({
      where: { id: keyId, organization_id: orgId },
    });
    if (!key) throw new NotFoundException('API key not found');

    const secret = crypto.randomBytes(32).toString('base64url');
    key.key_hash = crypto.createHash('sha256').update(secret).digest('hex');
    key.key_secret_encrypted = secret;
    key.status = 'active';
    key.last_used_at = null;
    const saved = await this.apiKeyRepo.save(key);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'api.key_rotate',
      resource_type: 'api_management_key',
      resource_id: saved.id,
    });

    return { key: saved, secret };
  }

  async validateApiKey(secret: string): Promise<{ orgId: string; keyId: string; scopes: string[] } | null> {
    const keyHash = crypto.createHash('sha256').update(secret).digest('hex');
    const key = await this.apiKeyRepo.findOne({ where: { key_hash: keyHash, status: 'active' } });
    if (!key) return null;
    if (key.expires_at && new Date(key.expires_at) < new Date()) return null;

    key.total_requests += 1;
    key.last_used_at = new Date();
    await this.apiKeyRepo.save(key);

    return { orgId: key.organization_id, keyId: key.id, scopes: key.scopes };
  }

  // ---------------------------------------------------------------- API versions

  async listApiVersions(orgId: string): Promise<ApiVersion[]> {
    return this.apiVersionRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createApiVersion(
    actor: { id: string; organization_id: string },
    body: {
      version: string;
      description: string;
      openapi_spec?: string;
      changelog?: Record<string, any>;
      is_default?: boolean;
    },
  ): Promise<ApiVersion> {
    const orgId = actor.organization_id;
    const existing = await this.apiVersionRepo.findOne({
      where: { organization_id: orgId, version: body.version },
    });
    if (existing) throw new ConflictException('API version already exists');

    if (body.is_default) {
      await this.apiVersionRepo.update(
        { organization_id: orgId, is_default: true },
        { is_default: false },
      );
    }

    const version = this.apiVersionRepo.create({
      organization_id: orgId,
      version: body.version,
      description: body.description,
      status: 'draft',
      openapi_spec: body.openapi_spec ?? null,
      changelog: body.changelog ?? {},
      is_default: body.is_default ?? false,
      created_by: actor.id,
    });
    return this.apiVersionRepo.save(version);
  }

  async publishApiVersion(
    actor: { id: string; organization_id: string },
    versionId: string,
  ): Promise<ApiVersion> {
    const orgId = actor.organization_id;
    const version = await this.apiVersionRepo.findOne({
      where: { id: versionId, organization_id: orgId },
    });
    if (!version) throw new NotFoundException('API version not found');
    version.status = 'published';
    return this.apiVersionRepo.save(version);
  }

  // ---------------------------------------------------------------- API docs

  async listApiDocs(orgId: string): Promise<ApiDoc[]> {
    return this.apiDocRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createApiDoc(
    actor: { id: string; organization_id: string },
    body: {
      title: string;
      content: string;
      is_published?: boolean;
    },
  ): Promise<ApiDoc> {
    const orgId = actor.organization_id;
    const doc = this.apiDocRepo.create({
      organization_id: orgId,
      title: body.title,
      content: body.content,
      is_published: body.is_published ?? false,
      created_by: actor.id,
    });
    return this.apiDocRepo.save(doc);
  }

  async getApiDoc(orgId: string, id: string): Promise<ApiDoc> {
    const doc = await this.apiDocRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!doc) throw new NotFoundException('API doc not found');
    doc.view_count += 1;
    await this.apiDocRepo.save(doc);
    return doc;
  }

  async getApiStats(orgId: string): Promise<{
    keys: number;
    active_keys: number;
    versions: number;
    published_versions: number;
    docs: number;
    total_requests: number;
  }> {
    const [keys, activeKeys, versions, publishedVersions, docs, totalRequests] =
      await Promise.all([
        this.apiKeyRepo.count({ where: { organization_id: orgId } }),
        this.apiKeyRepo.count({ where: { organization_id: orgId, status: 'active' } }),
        this.apiVersionRepo.count({ where: { organization_id: orgId } }),
        this.apiVersionRepo.count({ where: { organization_id: orgId, status: 'published' } }),
        this.apiDocRepo.count({ where: { organization_id: orgId } }),
        this.apiKeyRepo
          .createQueryBuilder('k')
          .where('k.organization_id = :orgId', { orgId })
          .select('COALESCE(SUM(k.total_requests), 0)', 'total')
          .getRawOne(),
      ]);
    return {
      keys,
      active_keys: activeKeys,
      versions,
      published_versions: publishedVersions,
      docs,
      total_requests: Number((totalRequests as any).total || 0),
    };
  }
}
