import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataAsset, AssetStatus, AssetType, SensitivityLevel } from './entities/data-asset.entity';
import { DataLineage, LineageStatus, LineageType, TransformationType } from './entities/data-lineage.entity';
import { DataImpact, ImpactStatus, ImpactSeverity, ImpactType } from './entities/data-impact.entity';
import { DataCatalog, CatalogEntryType } from './entities/data-catalog.entity';

export interface AssetSummary {
  total_assets: number;
  by_status: Record<AssetStatus, number>;
  by_type: Record<AssetType, number>;
  by_sensitivity: Record<SensitivityLevel, number>;
  active_assets: number;
}

export interface LineageSummary {
  total_lineage: number;
  by_status: Record<LineageStatus, number>;
  by_type: Record<LineageType, number>;
  active_lineage: number;
}

export interface ImpactSummary {
  total_impacts: number;
  by_status: Record<ImpactStatus, number>;
  by_severity: Record<ImpactSeverity, number>;
  open_impacts: number;
  critical_impacts: number;
}

export interface CatalogSummary {
  total_entries: number;
  by_type: Record<CatalogEntryType, number>;
  featured_entries: number;
  active_entries: number;
}

@Injectable()
export class DataLineageService {
  private readonly logger = new Logger(DataLineageService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(DataAsset)
    private readonly assetRepo: Repository<DataAsset>,
    @InjectRepository(DataLineage)
    private readonly lineageRepo: Repository<DataLineage>,
    @InjectRepository(DataImpact)
    private readonly impactRepo: Repository<DataImpact>,
    @InjectRepository(DataCatalog)
    private readonly catalogRepo: Repository<DataCatalog>,
    private readonly audit: AuditService,
    @Inject(WebhooksService) private readonly webhooks?: WebhooksService,
  ) {}

  private async log(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`DL audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    orgId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`DL event ${topic} failed: ${String(error)}`);
    }
  }

  // ============================================================
  // Data Assets
  // ============================================================

  async createAsset(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<DataAsset> {
    const existing = await this.assetRepo.findOne({
      where: { qualified_name: dto.qualified_name, organization_id: orgId },
    });
    if (existing) {
      throw new ConflictException(`Asset ${dto.qualified_name} already exists`);
    }

    const asset = this.assetRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      asset_type: dto.asset_type,
      qualified_name: dto.qualified_name,
      status: AssetStatus.ACTIVE,
      sensitivity_level: dto.sensitivity_level || SensitivityLevel.INTERNAL,
      location: dto.location || null,
      schema: dto.schema || {},
      properties: dto.properties || {},
      tags: dto.tags || [],
      owners: dto.owners || [],
      stewards: dto.stewards || [],
      metadata: dto.metadata || {},
      created_by: actorId || '',
    } as any);

    const saved: DataAsset = await this.assetRepo.save(asset);
    await this.log(orgId, actorId, 'dl.asset.created', 'dl_data_asset', saved.id, {
      qualified_name: saved.qualified_name,
      type: saved.asset_type,
    });
    await this.emit(orgId, 'dl.asset.created', {
      asset_id: saved.id,
      qualified_name: saved.qualified_name,
      type: saved.asset_type,
    });
    return saved;
  }

  async listAssets(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: AssetStatus;
      asset_type?: AssetType;
      sensitivity_level?: SensitivityLevel;
      search?: string;
      tag?: string;
      owner?: string;
    },
  ): Promise<{ assets: DataAsset[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.assetRepo.createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('a.status = :status', { status: query.status });
    if (query.asset_type) qb.andWhere('a.asset_type = :type', { type: query.asset_type });
    if (query.sensitivity_level) {
      qb.andWhere('a.sensitivity_level = :sensitivity', { sensitivity: query.sensitivity_level });
    }
    if (query.tag) qb.andWhere('a.tags @> :tag', { tag: JSON.stringify([query.tag]) });
    if (query.owner) {
      qb.andWhere('a.owners @> :owner', { owner: JSON.stringify([{ user_id: query.owner }]) });
    }
    if (query.search) {
      qb.andWhere('(a.name ILIKE :search OR a.qualified_name ILIKE :search OR a.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { assets: items, total };
  }

  async getAsset(orgId: string, id: string): Promise<DataAsset> {
    const asset = await this.assetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!asset) throw new NotFoundException('Data asset not found');
    return asset;
  }

  async updateAsset(
    orgId: string,
    id: string,
    dto: any,
    actorId?: string,
  ): Promise<DataAsset> {
    const asset = await this.getAsset(orgId, id);

    const allowed = [
      'name', 'description', 'location', 'schema', 'properties', 'tags',
      'owners', 'stewards', 'metadata',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) {
        (asset as any)[key] = dto[key];
      }
    }

    const saved = await this.assetRepo.save(asset);
    await this.log(orgId, actorId, 'dl.asset.updated', 'dl_data_asset', id, {
      changes: Object.keys(dto),
    });
    return saved;
  }

  async deleteAsset(orgId: string, id: string, actorId?: string): Promise<{ deleted: boolean }> {
    const asset = await this.getAsset(orgId, id);
    await this.assetRepo.remove(asset);
    await this.log(orgId, actorId, 'dl.asset.deleted', 'dl_data_asset', id, {
      qualified_name: asset.qualified_name,
    });
    return { deleted: true };
  }

  async getAssetSummary(orgId: string): Promise<AssetSummary> {
    const assets = await this.assetRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<AssetStatus, number> = {
      active: 0,
      inactive: 0,
      deprecated: 0,
      archived: 0,
    };
    const byType: Record<AssetType, number> = {
      table: 0,
      view: 0,
      file: 0,
      api: 0,
      report: 0,
      dashboard: 0,
      pipeline: 0,
      stream: 0,
      ml_model: 0,
    };
    const bySensitivity: Record<SensitivityLevel, number> = {
      public: 0,
      internal: 0,
      confidential: 0,
      restricted: 0,
    };

    let activeCount = 0;

    for (const a of assets) {
      byStatus[a.status] = (byStatus[a.status] || 0) + 1;
      byType[a.assetType] = (byType[a.assetType] || 0) + 1;
      bySensitivity[a.sensitivityLevel] = (bySensitivity[a.sensitivityLevel] || 0) + 1;
      if (a.status === AssetStatus.ACTIVE) activeCount++;
    }

    return {
      total_assets: assets.length,
      by_status: byStatus,
      by_type: byType,
      by_sensitivity: bySensitivity,
      active_assets: activeCount,
    };
  }

  // ============================================================
  // Data Lineage
  // ============================================================

  async createLineage(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<DataLineage> {
    const sourceAsset = await this.assetRepo.findOne({
      where: { id: dto.source_asset_id, organization_id: orgId },
    });
    if (!sourceAsset) throw new NotFoundException('Source data asset not found');

    const targetAsset = await this.assetRepo.findOne({
      where: { id: dto.target_asset_id, organization_id: orgId },
    });
    if (!targetAsset) throw new NotFoundException('Target data asset not found');

    const lineage = this.lineageRepo.create({
      organization_id: orgId,
      source_asset_id: dto.source_asset_id,
      source_asset_name: dto.source_asset_name || sourceAsset.name,
      target_asset_id: dto.target_asset_id,
      target_asset_name: dto.target_asset_name || targetAsset.name,
      lineage_type: dto.lineage_type,
      status: LineageStatus.ACTIVE,
      source_column: dto.source_column || null,
      target_column: dto.target_column || null,
      transformation_type: dto.transformation_type || TransformationType.COPY,
      transformation_logic: dto.transformation_logic || null,
      transformation_config: dto.transformation_config || {},
      job_id: dto.job_id || null,
      job_name: dto.job_name || null,
      metadata: dto.metadata || {},
      is_automated: dto.is_automated || false,
      created_by: actorId || '',
    } as any);

    const saved: DataLineage = await this.lineageRepo.save(lineage);

    await this.log(orgId, actorId, 'dl.lineage.created', 'dl_data_lineage', saved.id, {
      source_asset_id: dto.source_asset_id,
      target_asset_id: dto.target_asset_id,
    });
    await this.emit(orgId, 'dl.lineage.created', {
      lineage_id: saved.id,
      source_asset_id: dto.source_asset_id,
      target_asset_id: dto.target_asset_id,
    });
    return saved;
  }

  async listLineage(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: LineageStatus;
      lineage_type?: LineageType;
      source_asset_id?: string;
      target_asset_id?: string;
      search?: string;
    },
  ): Promise<{ lineage: DataLineage[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.lineageRepo.createQueryBuilder('l')
      .where('l.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('l.status = :status', { status: query.status });
    if (query.lineage_type) qb.andWhere('l.lineage_type = :type', { type: query.lineage_type });
    if (query.source_asset_id) {
      qb.andWhere('l.source_asset_id = :sourceId', { sourceId: query.source_asset_id });
    }
    if (query.target_asset_id) {
      qb.andWhere('l.target_asset_id = :targetId', { targetId: query.target_asset_id });
    }
    if (query.search) {
      qb.andWhere('(l.source_asset_name ILIKE :search OR l.target_asset_name ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('l.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { lineage: items, total };
  }

  async getLineageSummary(orgId: string): Promise<LineageSummary> {
    const lineage = await this.lineageRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<LineageStatus, number> = {
      active: 0,
      inactive: 0,
      broken: 0,
      pending_verification: 0,
    };
    const byType: Record<LineageType, number> = {
      column_level: 0,
      table_level: 0,
      file_level: 0,
      api_level: 0,
    };

    let activeCount = 0;

    for (const l of lineage) {
      byStatus[l.status] = (byStatus[l.status] || 0) + 1;
      byType[l.lineageType] = (byType[l.lineageType] || 0) + 1;
      if (l.status === LineageStatus.ACTIVE) activeCount++;
    }

    return {
      total_lineage: lineage.length,
      by_status: byStatus,
      by_type: byType,
      active_lineage: activeCount,
    };
  }

  async getLineageGraph(orgId: string, assetId: string): Promise<{
    nodes: Array<{ id: string; name: string; type: string }>;
    edges: Array<{ source: string; target: string; type: string }>;
  }> {
    const asset = await this.getAsset(orgId, assetId);

    const upstream = await this.lineageRepo.find({
      where: { organization_id: orgId, target_asset_id: assetId, status: LineageStatus.ACTIVE },
    });

    const downstream = await this.lineageRepo.find({
      where: { organization_id: orgId, source_asset_id: assetId, status: LineageStatus.ACTIVE },
    });

    const nodes = new Map<string, { id: string; name: string; type: string }>();
    nodes.set(assetId, {
      id: assetId,
      name: asset.name,
      type: asset.assetType,
    });

    const edges: Array<{ source: string; target: string; type: string }> = [];

    for (const u of upstream) {
      const sourceAsset = await this.assetRepo.findOne({
        where: { id: u.source_asset_id, organization_id: orgId },
      });
      if (sourceAsset) {
        nodes.set(u.source_asset_id, {
          id: u.source_asset_id,
          name: u.source_asset_name || sourceAsset.name,
          type: sourceAsset.assetType,
        });
        edges.push({
          source: u.source_asset_id,
          target: assetId,
          type: u.lineageType,
        });
      }
    }

    for (const d of downstream) {
      const targetAsset = await this.assetRepo.findOne({
        where: { id: d.target_asset_id, organization_id: orgId },
      });
      if (targetAsset) {
        nodes.set(d.target_asset_id, {
          id: d.target_asset_id,
          name: d.target_asset_name || targetAsset.name,
          type: targetAsset.assetType,
        });
        edges.push({
          source: assetId,
          target: d.target_asset_id,
          type: d.lineageType,
        });
      }
    }

    return {
      nodes: Array.from(nodes.values()),
      edges,
    };
  }

  // ============================================================
  // Data Impact
  // ============================================================

  async createImpact(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<DataImpact> {
    const sourceAsset = await this.assetRepo.findOne({
      where: { id: dto.source_asset_id, organization_id: orgId },
    });
    if (!sourceAsset) throw new NotFoundException('Source data asset not found');

    const impact = this.impactRepo.create({
      organization_id: orgId,
      title: dto.title,
      description: dto.description || null,
      impact_type: dto.impact_type,
      severity: dto.severity,
      status: ImpactStatus.OPEN,
      source_asset_id: dto.source_asset_id,
      source_asset_name: dto.source_asset_name || sourceAsset.name,
      downstream_assets: dto.downstream_assets || [],
      affected_pipelines: dto.affected_pipelines || [],
      affected_reports: dto.affected_reports || [],
      mitigation_plan: dto.mitigation_plan || null,
      assigned_to: dto.assigned_to || null,
      assigned_to_name: dto.assigned_to_name || null,
      detected_at: new Date(),
      metadata: dto.metadata || {},
      created_by: actorId || '',
    } as any);

    impact.affected_assets_count = impact.downstream_assets.length;

    const saved: DataImpact = await this.impactRepo.save(impact);
    await this.log(orgId, actorId, 'dl.impact.created', 'dl_data_impact', saved.id, {
      source_asset_id: dto.source_asset_id,
      severity: dto.severity,
    });
    await this.emit(orgId, 'dl.impact.created', {
      impact_id: saved.id,
      source_asset_id: dto.source_asset_id,
      severity: saved.severity,
    });
    return saved;
  }

  async listImpacts(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      status?: ImpactStatus;
      severity?: ImpactSeverity;
      impact_type?: ImpactType;
      source_asset_id?: string;
      assigned_to?: string;
      search?: string;
    },
  ): Promise<{ impacts: DataImpact[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.impactRepo.createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });

    if (query.status) qb.andWhere('i.status = :status', { status: query.status });
    if (query.severity) qb.andWhere('i.severity = :severity', { severity: query.severity });
    if (query.impact_type) qb.andWhere('i.impact_type = :type', { type: query.impact_type });
    if (query.source_asset_id) {
      qb.andWhere('i.source_asset_id = :sourceId', { sourceId: query.source_asset_id });
    }
    if (query.assigned_to) {
      qb.andWhere('i.assigned_to = :assignedTo', { assignedTo: query.assigned_to });
    }
    if (query.search) {
      qb.andWhere('(i.title ILIKE :search OR i.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('i.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { impacts: items, total };
  }

  async getImpactSummary(orgId: string): Promise<ImpactSummary> {
    const impacts = await this.impactRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<ImpactStatus, number> = {
      open: 0,
      investigating: 0,
      mitigated: 0,
      resolved: 0,
      accepted: 0,
    };
    const bySeverity: Record<ImpactSeverity, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };

    let openCount = 0;
    let criticalCount = 0;

    for (const i of impacts) {
      byStatus[i.status] = (byStatus[i.status] || 0) + 1;
      bySeverity[i.severity] = (bySeverity[i.severity] || 0) + 1;
      if (i.status === ImpactStatus.OPEN) openCount++;
      if (i.severity === ImpactSeverity.CRITICAL) criticalCount++;
    }

    return {
      total_impacts: impacts.length,
      by_status: byStatus,
      by_severity: bySeverity,
      open_impacts: openCount,
      critical_impacts: criticalCount,
    };
  }

  async resolveImpact(
    orgId: string,
    id: string,
    resolutionNotes: string,
    actorId?: string,
  ): Promise<DataImpact> {
    const impact = await this.impactRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!impact) throw new NotFoundException('Data impact not found');

    impact.status = ImpactStatus.RESOLVED;
    impact.resolution_notes = resolutionNotes;
    impact.resolved_at = new Date();

    const saved = await this.impactRepo.save(impact);
    await this.log(orgId, actorId, 'dl.impact.resolved', 'dl_data_impact', id, {
      resolution_notes: resolutionNotes,
    });
    return saved;
  }

  // ============================================================
  // Data Catalog
  // ============================================================

  async createCatalogEntry(
    orgId: string,
    dto: any,
    actorId?: string,
  ): Promise<DataCatalog> {
    const entry = this.catalogRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      entry_type: dto.entry_type,
      asset_url: dto.asset_url || null,
      schema: dto.schema || {},
      sample_data: dto.sample_data || [],
      tags: dto.tags || [],
      business_terms: dto.business_terms || [],
      owners: dto.owners || [],
      metadata: dto.metadata || {},
      is_featured: dto.is_featured || false,
      created_by: actorId || '',
    } as any);

    const saved: DataCatalog = await this.catalogRepo.save(entry);
    await this.log(orgId, actorId, 'dl.catalog.created', 'dl_data_catalog', saved.id, {
      name: dto.name,
      type: dto.entry_type,
    });
    await this.emit(orgId, 'dl.catalog.created', {
      catalog_id: saved.id,
      name: saved.name,
      type: saved.entry_type,
    });
    return saved;
  }

  async listCatalogEntries(
    orgId: string,
    query: {
      page?: number;
      limit?: number;
      entry_type?: CatalogEntryType;
      search?: string;
      tag?: string;
      is_featured?: boolean;
      is_active?: boolean;
    },
  ): Promise<{ entries: DataCatalog[]; total: number }> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(500, Math.max(1, query.limit || 20));
    const skip = (page - 1) * limit;

    const qb = this.catalogRepo.createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });

    if (query.entry_type) qb.andWhere('c.entry_type = :type', { type: query.entry_type });
    if (query.tag) qb.andWhere('c.tags @> :tag', { tag: JSON.stringify([query.tag]) });
    if (query.is_featured !== undefined) {
      qb.andWhere('c.is_featured = :featured', { featured: query.is_featured });
    }
    if (query.is_active !== undefined) {
      qb.andWhere('c.is_active = :active', { active: query.is_active });
    }
    if (query.search) {
      qb.andWhere('(c.name ILIKE :search OR c.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { entries: items, total };
  }

  async getCatalogSummary(orgId: string): Promise<CatalogSummary> {
    const entries = await this.catalogRepo.find({
      where: { organization_id: orgId },
    });

    const byType: Record<CatalogEntryType, number> = {
      dataset: 0,
      report: 0,
      dashboard: 0,
      ml_model: 0,
      api: 0,
    };

    let featuredCount = 0;
    let activeCount = 0;

    for (const e of entries) {
      byType[e.entryType] = (byType[e.entryType] || 0) + 1;
      if (e.isFeatured) featuredCount++;
      if (e.isActive) activeCount++;
    }

    return {
      total_entries: entries.length,
      by_type: byType,
      featured_entries: featuredCount,
      active_entries: activeCount,
    };
  }
}
