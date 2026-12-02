import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, randomBytes } from 'crypto';
import {
  ApiManagementKey,
  ApiVersion,
  ApiDoc,
  ApiKeyStatus,
} from './entities';

@Injectable()
export class ApiManagementService {
  constructor(
    @InjectRepository(ApiManagementKey)
    private readonly keyRepo: Repository<ApiManagementKey>,
    @InjectRepository(ApiVersion)
    private readonly versionRepo: Repository<ApiVersion>,
    @InjectRepository(ApiDoc)
    private readonly docRepo: Repository<ApiDoc>,
  ) {}

  async listKeys(organizationId: string): Promise<ApiManagementKey[]> {
    return this.keyRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createKey(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<{ key: ApiManagementKey; secret: string }> {
    const prefix = (data.key_prefix || randomBytes(4).toString('hex')).toUpperCase();
    const secret = randomBytes(24).toString('base64url');
    const keyHash = createHash('sha256').update(secret).digest('hex');
    const key = this.keyRepo.create({
      organization_id: organizationId,
      name: data.name,
      key_prefix: prefix,
      key_hash: keyHash,
      key_secret_encrypted: secret,
      scopes: data.scopes ?? [],
      allowed_ips: data.allowed_ips ?? [],
      rate_limit_per_minute: data.rate_limit_per_minute ?? 120,
      status: 'active' as ApiKeyStatus,
      expires_at: data.expires_at ?? null,
      created_by: actorId,
    });
    const saved = await this.keyRepo.save(key);
    return { key: saved, secret };
  }

  async getKey(id: string, organizationId: string): Promise<ApiManagementKey> {
    const k = await this.keyRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!k) throw new NotFoundException('API key not found');
    return k;
  }

  async revokeKey(id: string, organizationId: string): Promise<void> {
    const k = await this.getKey(id, organizationId);
    k.status = 'disabled' as ApiKeyStatus;
    await this.keyRepo.save(k);
  }

  async listVersions(organizationId: string): Promise<ApiVersion[]> {
    return this.versionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createVersion(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<ApiVersion> {
    if (data.is_default) {
      await this.versionRepo.update(
        { organization_id: organizationId, is_default: true },
        { is_default: false },
      );
    }
    const version = this.versionRepo.create({
      organization_id: organizationId,
      version: data.version,
      description: data.description,
      status: data.status ?? 'draft',
      openapi_spec: data.openapi_spec ?? null,
      changelog: data.changelog ?? {},
      is_default: data.is_default ?? false,
      created_by: actorId,
    });
    return this.versionRepo.save(version);
  }

  async listDocs(organizationId: string): Promise<ApiDoc[]> {
    return this.docRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async createDoc(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<ApiDoc> {
    const doc = this.docRepo.create({
      organization_id: organizationId,
      title: data.title,
      content: data.content,
      is_published: data.is_published ?? false,
      created_by: actorId,
    });
    return this.docRepo.save(doc);
  }

  async incrementView(id: string): Promise<void> {
    await this.docRepo.increment({ id }, 'view_count', 1);
  }
}
