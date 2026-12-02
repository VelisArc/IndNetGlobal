import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DigitalAsset, DigitalAssetStatus } from './entities/digital-asset.entity';

export interface DigitalAssetList {
  items: DigitalAsset[];
  total: number;
}

@Injectable()
export class DigitalAssetsService {
  constructor(
    @InjectRepository(DigitalAsset)
    private readonly repo: Repository<DigitalAsset>,
  ) {}

  async upload(
    organizationId: string,
    actorId: string,
    data: {
      original_filename: string;
      storage_path: string;
      storage_key: string;
      mime_type: string;
      size_bytes: number;
      sha256?: string;
      folder?: string;
      description?: string;
      tags?: string[];
      is_public?: boolean;
      expires_at?: Date;
    },
  ): Promise<DigitalAsset> {
    const asset = this.repo.create({
      organization_id: organizationId,
      original_filename: data.original_filename,
      storage_path: data.storage_path,
      storage_key: data.storage_key,
      mime_type: data.mime_type,
      size_bytes: data.size_bytes,
      sha256: data.sha256 ?? null,
      folder: data.folder ?? null,
      description: data.description ?? null,
      tags: data.tags ?? [],
      metadata: {},
      is_public: data.is_public ?? false,
      expires_at: data.expires_at ?? null,
      created_by: actorId,
      updated_by: actorId,
    });
    return this.repo.save(asset);
  }

  async list(
    organizationId: string,
    { page = 1, limit = 20, status, folder, q }: any = {},
  ): Promise<DigitalAssetList> {
    const qb = this.repo.createQueryBuilder('a').where(
      'a.organization_id = :org',
      { org: organizationId },
    );
    if (status) qb.andWhere('a.status = :status', { status });
    if (folder) qb.andWhere('a.folder = :folder', { folder });
    if (q) qb.andWhere('a.original_filename ILIKE :q', { q: `%${q}%` });
    const p = Math.max(1, parseInt(page, 10));
    const l = Math.min(100, Math.max(1, parseInt(limit, 10)));
    qb.skip((p - 1) * l).take(l).orderBy('a.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async get(id: string, organizationId: string): Promise<DigitalAsset> {
    const asset = await this.repo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!asset) throw new NotFoundException('Digital asset not found');
    return asset;
  }

  async update(
    id: string,
    organizationId: string,
    actorId: string,
    data: Partial<{
      name: string;
      folder: string;
      description: string;
      tags: string[];
      is_public: boolean;
      status: DigitalAssetStatus;
    }>,
  ): Promise<DigitalAsset> {
    const asset = await this.get(id, organizationId);
    Object.assign(asset, data, { updated_by: actorId });
    return this.repo.save(asset);
  }

  async remove(id: string, organizationId: string): Promise<void> {
    const asset = await this.get(id, organizationId);
    await this.repo.remove(asset);
  }
}
