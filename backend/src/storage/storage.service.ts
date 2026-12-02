import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as crypto from 'crypto';
import { Readable } from 'stream';

import { StorageBucket } from './entities/storage-bucket.entity';
import { StorageObject } from './entities/storage-object.entity';
import { StorageUpload } from './entities/storage-upload.entity';
import { StorageAdapter } from './storage.adapter';
import { LocalStorageAdapter } from './adapters/local.adapter';
import { AwsS3StorageAdapter } from './adapters/aws-s3.adapter';
import { AuditService } from '../audit/audit.service';

export interface CreateBucketDto {
  name: string;
  slug?: string;
  provider?: 'local' | 's3' | 'gcs' | 'azure';
  config?: Record<string, any>;
  credentials?: Record<string, any>;
  is_default?: boolean;
  cdn_url?: string;
}

export interface UploadObjectDto {
  organization_id: string;
  bucket_id: string;
  storage_key: string;
  original_filename: string;
  mime_type: string;
  size: number;
  stream: NodeJS.ReadableStream;
  uploaded_by?: string;
  metadata?: Record<string, any>;
  is_public?: boolean;
  expires_at?: Date;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private adapters = new Map<string, StorageAdapter>();

  constructor(
    @InjectRepository(StorageBucket)
    private readonly bucketRepo: Repository<StorageBucket>,
    @InjectRepository(StorageObject)
    private readonly objectRepo: Repository<StorageObject>,
    @InjectRepository(StorageUpload)
    private readonly uploadRepo: Repository<StorageUpload>,
    private readonly dataSource: DataSource,
    private readonly localAdapter: LocalStorageAdapter,
    private readonly s3Adapter: AwsS3StorageAdapter,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
  ) {
    this.adapters.set('local', localAdapter);
    this.adapters.set('s3', s3Adapter);
  }

  private adapterFor(bucket: StorageBucket): StorageAdapter {
    const adapter = this.adapters.get(bucket.provider);
    if (!adapter) {
      throw new BadRequestException(`No storage adapter for provider: ${bucket.provider}`);
    }
    return adapter;
  }

  async listBuckets(organizationId: string): Promise<StorageBucket[]> {
    return this.bucketRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async getBucket(organizationId: string, id: string): Promise<StorageBucket> {
    const bucket = await this.bucketRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!bucket) throw new NotFoundException('Storage bucket not found');
    return bucket;
  }

  async createBucket(organizationId: string, actorId: string, dto: CreateBucketDto): Promise<StorageBucket> {
    const slug = dto.slug || dto.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const existing = await this.bucketRepo.findOne({ where: { slug, organization_id: organizationId } });
    if (existing) throw new BadRequestException('A bucket with this slug already exists');

    const bucket = this.bucketRepo.create({
      organization_id: organizationId,
      name: dto.name,
      slug,
      provider: dto.provider || 'local',
      status: 'active',
      config: dto.config || {},
      credentials: dto.credentials ?? null,
      is_default: dto.is_default ?? false,
      cdn_url: dto.cdn_url ?? null,
      object_count: 0,
      total_size_bytes: 0,
    });
    const saved = await this.bucketRepo.save(bucket);

    if (dto.is_default) {
      await this.bucketRepo.createQueryBuilder()
        .update(StorageBucket)
        .set({ is_default: false })
        .where('organization_id = :orgId', { orgId: organizationId })
        .andWhere('id <> :id', { id: saved.id })
        .execute();
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'storage.bucket.create',
      resource_type: 'storage_bucket',
      resource_id: saved.id,
      metadata: { name: dto.name, slug, provider: bucket.provider },
    });

    return saved;
  }

  async updateBucket(
    organizationId: string,
    id: string,
    actorId: string,
    dto: Partial<CreateBucketDto>,
  ): Promise<StorageBucket> {
    const bucket = await this.getBucket(organizationId, id);
    Object.assign(bucket, dto);
    const saved = await this.bucketRepo.save(bucket);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'storage.bucket.update',
      resource_type: 'storage_bucket',
      resource_id: saved.id,
      metadata: { updated_fields: Object.keys(dto) },
    });

    return saved;
  }

  async deleteBucket(organizationId: string, id: string, actorId: string): Promise<void> {
    const bucket = await this.getBucket(organizationId, id);
    const objectCount = await this.objectRepo.count({ where: { bucket_id: id, status: 'ready' } });
    if (objectCount > 0) {
      throw new BadRequestException('Cannot delete a bucket that still contains objects');
    }
    await this.bucketRepo.remove(bucket);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'storage.bucket.delete',
      resource_type: 'storage_bucket',
      resource_id: id,
      metadata: { name: bucket.name },
    });
  }

  async getDefaultBucket(organizationId: string): Promise<StorageBucket | null> {
    return this.bucketRepo.findOne({
      where: { organization_id: organizationId, is_default: true },
    });
  }

  async uploadObject(dto: UploadObjectDto): Promise<StorageObject> {
    const bucket = await this.bucketRepo.findOne({
      where: { id: dto.bucket_id, organization_id: dto.organization_id },
    });
    if (!bucket) throw new NotFoundException('Storage bucket not found');
    if (bucket.status !== 'active') throw new ForbiddenException('Bucket is not active');

    const adapter = this.adapterFor(bucket);
    const sha256 = crypto.createHash('sha256');

    const chunks: Buffer[] = [];
    for await (const chunk of dto.stream) {
      const buf = Buffer.from(chunk);
      sha256.update(buf);
      chunks.push(buf);
    }
    const buffer = Buffer.concat(chunks);
    const digest = sha256.digest('hex');

    // The source stream has already been consumed to compute the checksum and
    // the stored bytes, so hand the adapter a fresh stream over that buffer.
    const result = await adapter.putObject(
      bucket,
      dto.storage_key,
      Readable.from(buffer),
      dto.size,
      dto.mime_type,
    );

    const object = this.objectRepo.create({
      organization_id: bucket.organization_id,
      bucket_id: bucket.id,
      storage_key: dto.storage_key,
      original_filename: dto.original_filename,
      mime_type: dto.mime_type,
      size_bytes: dto.size,
      sha256: digest,
      status: 'ready',
      metadata: dto.metadata || {},
      uploaded_by: dto.uploaded_by ?? null,
      uploaded_at: new Date(),
      is_public: dto.is_public ?? false,
      expires_at: dto.expires_at ?? null,
    });
    const saved = await this.objectRepo.save(object);

    await this.bucketRepo.increment({ id: bucket.id }, 'object_count', 1);
    await this.bucketRepo.increment({ id: bucket.id }, 'total_size_bytes', dto.size);

    await this.auditService.log({
      organization_id: bucket.organization_id,
      actor_user_id: dto.uploaded_by ?? null,
      action: 'storage.object.upload',
      resource_type: 'storage_object',
      resource_id: saved.id,
      metadata: { bucket_id: bucket.id, storage_key: dto.storage_key, size: dto.size, etag: result.etag },
    });

    return saved;
  }

  async listObjects(organizationId: string, bucketId?: string, options?: { page?: number; limit?: number }) {
    const where: any = { organization_id: organizationId };
    if (bucketId) where.bucket_id = bucketId;
    const p = Math.max(options?.page ?? 1, 1);
    const l = Math.min(options?.limit ?? 20, 100);
    const [items, total] = await this.objectRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: (p - 1) * l,
      take: l,
    });
    return { items, total, page: p, limit: l };
  }

  async getObject(organizationId: string, id: string): Promise<StorageObject> {
    const object = await this.objectRepo.findOne({ where: { id, organization_id: organizationId } });
    if (!object) throw new NotFoundException('Storage object not found');
    return object;
  }

  async getObjectStream(organizationId: string, id: string): Promise<{ object: StorageObject; stream: NodeJS.ReadableStream }> {
    const object = await this.getObject(organizationId, id);
    if (object.status !== 'ready') throw new BadRequestException('Object is not ready for download');
    const bucket = await this.bucketRepo.findOne({ where: { id: object.bucket_id } });
    if (!bucket) throw new NotFoundException('Bucket not found');
    const adapter = this.adapterFor(bucket);
    const result = await adapter.getObject(bucket, object.storage_key);
    await this.objectRepo.increment({ id: object.id }, 'download_count', 1);
    await this.objectRepo.update({ id: object.id }, { last_downloaded_at: new Date() });
    return { object, stream: result.stream };
  }

  async deleteObject(organizationId: string, id: string, actorId: string): Promise<void> {
    const object = await this.getObject(organizationId, id);
    const bucket = await this.bucketRepo.findOne({ where: { id: object.bucket_id } });
    if (!bucket) throw new NotFoundException('Bucket not found');
    const adapter = this.adapterFor(bucket);
    await adapter.deleteObject(bucket, object.storage_key);
    await this.objectRepo.remove(object);

    await this.bucketRepo.decrement({ id: bucket.id }, 'object_count', 1);
    await this.bucketRepo.decrement({ id: bucket.id }, 'total_size_bytes', object.size_bytes);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'storage.object.delete',
      resource_type: 'storage_object',
      resource_id: id,
      metadata: { bucket_id: bucket.id, storage_key: object.storage_key },
    });
  }

  async getPresignedUrl(
    organizationId: string,
    objectId: string,
    operation: 'get' | 'put',
    expiresInSeconds: number,
  ): Promise<string> {
    const object = await this.getObject(organizationId, objectId);
    const bucket = await this.bucketRepo.findOne({ where: { id: object.bucket_id } });
    if (!bucket) throw new NotFoundException('Bucket not found');
    const adapter = this.adapterFor(bucket);
    return adapter.getPresignedUrl(bucket, object.storage_key, operation, expiresInSeconds);
  }

  async getStorageSummary(organizationId: string) {
    const buckets = await this.listBuckets(organizationId);
    const totalObjects = buckets.reduce((sum, b) => sum + b.object_count, 0);
    const totalSize = buckets.reduce((sum, b) => sum + Number(b.total_size_bytes || 0), 0);
    return { buckets, total_objects: totalObjects, total_size_bytes: totalSize };
  }
}
