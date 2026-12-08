import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { ConflictMineralDueDiligence } from './entities/conflict-mineral-due-diligence.entity';
import {
  MINERAL_TYPE,
  RISK_DETERMINATION,
  DUE_DILIGENCE_STATUS,
  MineralType,
  RiskDetermination,
} from './entities/conflict-mineral-due-diligence.entity';
import {
  requireFields,
  requireEnum,
  requireNumber,
  requireString,
  parsePagination,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class ConflictMineralDueDiligenceService {
  private readonly logger = new Logger(ConflictMineralDueDiligenceService.name);

  constructor(
    @InjectRepository(ConflictMineralDueDiligence)
    private readonly diligenceRepo: Repository<ConflictMineralDueDiligence>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listDiligence(orgId: string, filters: {
    status?: string;
    mineralType?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.diligenceRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('c.due_diligence_status = :status', { status: filters.status });
    }
    if (filters.mineralType) {
      qb.andWhere('c.mineral_type = :mineralType', { mineralType: filters.mineralType });
    }
    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      items,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createDiligence(actor: any, body: {
    supply_chain_name: string;
    mineral_type?: string;
    mineral_types?: string[];
    product_description?: string | null;
    smelters_refiners?: any[];
    country_of_origin?: string[];
    risk_assessment?: any[];
    overall_risk_score?: number;
    risk_determination?: string;
    due_diligence_status?: string;
    mitigation_plan?: string | null;
    third_party_audit_report?: string | null;
    supporting_documents?: Record<string, unknown>;
    conflict_free_declaration?: boolean;
    next_review_date?: string | null;
    last_assessed_at?: string | null;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['supply_chain_name']);
    const supplyChainName = requireString(body.supply_chain_name, 'supply_chain_name', {
      min: 2, max: 200,
    });

    const mineralType = requireEnum(
      body.mineral_type || 'tin',
      'mineral_type',
      MINERAL_TYPE,
    );

    const mineralTypes = Array.isArray(body.mineral_types)
      ? (body.mineral_types as MineralType[])
      : [mineralType];
    const riskScore = requireNumber(body.overall_risk_score, 'overall_risk_score', {
      min: 0, max: 100,
    });
    const riskDetermination = requireEnum(
      body.risk_determination || 'low',
      'risk_determination',
      RISK_DETERMINATION,
    );
    const dueDiligenceStatus = requireEnum(
      body.due_diligence_status || 'not_started',
      'due_diligence_status',
      DUE_DILIGENCE_STATUS,
    );

    const existing = await this.diligenceRepo.findOne({
      where: { organization_id: orgId, supply_chain_name: supplyChainName },
    });
    if (existing) {
      throw new BadRequestException('A supply chain with this name already exists');
    }

    const saved = await this.diligenceRepo.save(this.diligenceRepo.create({
      organization_id: orgId,
      supply_chain_name: supplyChainName,
      mineral_type: mineralType,
      mineral_types: mineralTypes,
      product_description: requireString(body.product_description, 'product_description', { max: 2000 }) || null,
      smelters_refiners: Array.isArray(body.smelters_refiners) ? body.smelters_refiners : [],
      country_of_origin: Array.isArray(body.country_of_origin) ? body.country_of_origin : [],
      risk_assessment: Array.isArray(body.risk_assessment) ? body.risk_assessment : [],
      overall_risk_score: riskScore ?? 0,
      risk_determination: riskDetermination,
      due_diligence_status: dueDiligenceStatus,
      mitigation_plan: requireString(body.mitigation_plan, 'mitigation_plan', { max: 4000 }) || null,
      third_party_audit_report: requireString(body.third_party_audit_report, 'third_party_audit_report', { max: 2048 }) || null,
      conflict_free_declaration: body.conflict_free_declaration === true,
      supporting_documents: body.supporting_documents || {},
      next_review_date: body.next_review_date || null,
      last_assessed_at: body.last_assessed_at || null,
      assessed_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict.mineral.due_diligence_create',
      resource_type: 'conflict_mineral_due_diligence',
      resource_id: saved.id,
      metadata: { supply_chain_name: saved.supply_chain_name, mineral_type: saved.mineral_type },
    });

    await this.webhooks?.dispatchEvent(orgId, 'conflict.mineral.due_diligence_created', {
      diligence_id: saved.id,
      supply_chain_name: saved.supply_chain_name,
      risk_determination: saved.risk_determination,
    });

    return saved;
  }

  async getDiligence(orgId: string, id: string) {
    const item = await this.diligenceRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!item) throw new NotFoundException('Due diligence record not found');
    return item;
  }

  async updateDiligence(actor: any, orgId: string, id: string, body: any) {
    const item = await this.diligenceRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!item) throw new NotFoundException('Due diligence record not found');

    const updated = await this.diligenceRepo.save(this.diligenceRepo.merge(item, {
      supply_chain_name: requireString(body.supply_chain_name, 'supply_chain_name', { min: 2, max: 200 }) ?? item.supply_chain_name,
      mineral_type: body.mineral_type !== undefined
        ? requireEnum(body.mineral_type, 'mineral_type', MINERAL_TYPE)
        : item.mineral_type,
      mineral_types: Array.isArray(body.mineral_types) ? body.mineral_types : item.mineral_types,
      product_description: requireString(body.product_description, 'product_description', { max: 2000 }) ?? null,
      smelters_refiners: Array.isArray(body.smelters_refiners) ? body.smelters_refiners : item.smelters_refiners,
      country_of_origin: Array.isArray(body.country_of_origin) ? body.country_of_origin : item.country_of_origin,
      risk_assessment: Array.isArray(body.risk_assessment) ? body.risk_assessment : item.risk_assessment,
      overall_risk_score: requireNumber(body.overall_risk_score, 'overall_risk_score', { min: 0, max: 100 }) ?? item.overall_risk_score,
      risk_determination: body.risk_determination !== undefined
        ? requireEnum(body.risk_determination, 'risk_determination', RISK_DETERMINATION)
        : item.risk_determination,
      due_diligence_status: body.due_diligence_status !== undefined
        ? requireEnum(body.due_diligence_status, 'due_diligence_status', DUE_DILIGENCE_STATUS)
        : item.due_diligence_status,
      mitigation_plan: requireString(body.mitigation_plan, 'mitigation_plan', { max: 4000 }) ?? null,
      third_party_audit_report: requireString(body.third_party_audit_report, 'third_party_audit_report', { max: 2048 }) ?? null,
      conflict_free_declaration: body.conflict_free_declaration === true,
      supporting_documents: body.supporting_documents ?? item.supporting_documents,
      next_review_date: body.next_review_date !== undefined ? body.next_review_date || null : item.next_review_date,
      last_assessed_at: body.last_assessed_at !== undefined ? body.last_assessed_at || null : item.last_assessed_at,
      assessed_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict.mineral.due_diligence_update',
      resource_type: 'conflict_mineral_due_diligence',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'conflict.mineral.due_diligence_updated', {
      diligence_id: id,
      supply_chain_name: updated.supply_chain_name,
    });

    return updated;
  }

  async computeRiskScore(actor: any, orgId: string, id: string) {
    const item = await this.diligenceRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!item) throw new NotFoundException('Due diligence record not found');

    // Weighted risk computation across assessment categories
    const assessments = Array.isArray(item.risk_assessment) ? item.risk_assessment : [];
    let weightedScore = 0;
    let totalWeight = 0;
    const weights: Record<string, number> = {
      smelter_refiner_conformance: 30,
      country_of_origin_risk: 25,
      supply_chain_transparency: 20,
      third_party_audit: 15,
      conflict_free_declaration: 10,
    };

    for (const a of assessments) {
      const w = weights[a.category] || 10;
      weightedScore += (a.score || 0) * w;
      totalWeight += w;
    }

    const overallScore = totalWeight > 0 ? round2(weightedScore / totalWeight) : 0;
    let determination: RiskDetermination = 'low';
    if (overallScore >= 75) determination = 'critical';
    else if (overallScore >= 55) determination = 'high';
    else if (overallScore >= 35) determination = 'medium';
    else if (overallScore >= 15) determination = 'low';
    else determination = 'negligible';

    const updated = await this.diligenceRepo.save(this.diligenceRepo.merge(item, {
      overall_risk_score: overallScore,
      risk_determination: determination,
      last_assessed_at: new Date().toISOString(),
      assessed_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict.mineral.risk_score_compute',
      resource_type: 'conflict_mineral_due_diligence',
      resource_id: id,
      metadata: { overall_risk_score: overallScore, risk_determination: determination },
    });

    await this.webhooks?.dispatchEvent(orgId, 'conflict.mineral.risk_score_computed', {
      diligence_id: id,
      supply_chain_name: updated.supply_chain_name,
      overall_risk_score: overallScore,
      risk_determination: determination,
    });

    return updated;
  }

  async archiveDiligence(actor: any, orgId: string, id: string) {
    const item = await this.diligenceRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!item) throw new NotFoundException('Due diligence record not found');

    const updated = await this.diligenceRepo.save(this.diligenceRepo.merge(item, {
      due_diligence_status: 'blocked',
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict.mineral.due_diligence_archive',
      resource_type: 'conflict_mineral_due_diligence',
      resource_id: id,
    });

    return updated;
  }

  async getSummary(orgId: string) {
    const total = await this.diligenceRepo.count({ where: { organization_id: orgId } });
    const critical = await this.diligenceRepo.count({
      where: { organization_id: orgId, risk_determination: 'critical' },
    });
    const high = await this.diligenceRepo.count({
      where: { organization_id: orgId, risk_determination: 'high' },
    });
    const completed = await this.diligenceRepo.count({
      where: { organization_id: orgId, due_diligence_status: 'completed' },
    });
    const conflictFree = await this.diligenceRepo.count({
      where: { organization_id: orgId, conflict_free_declaration: true },
    });

    return { total, critical, high, completed, conflict_free_declarations: conflictFree };
  }
}
