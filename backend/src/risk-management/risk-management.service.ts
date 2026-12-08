import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import {
  Risk,
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_SEVERITIES,
  RISK_LIKELIHOODS,
} from './entities/risk.entity';
import { RiskMitigation } from './entities/risk-mitigation.entity';
import { RiskIncident } from './entities/risk-incident.entity';
import { CreateRiskDto, UpdateRiskDto, RiskQueryDto } from './dto';

type Actor = { id?: string; user_id?: string; organization_id: string };

function computeRiskScore(severity: string, likelihood: string): number {
  const sevMap: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  const likMap: Record<string, number> = {
    rare: 1,
    unlikely: 2,
    possible: 3,
    likely: 4,
    almost_certain: 5,
  };
  return Math.round((sevMap[severity] ?? 2) * (likMap[likelihood] ?? 3));
}

@Injectable()
export class RiskManagementService {
  constructor(
    @InjectRepository(Risk) private readonly risks: Repository<Risk>,
    @InjectRepository(RiskMitigation) private readonly mitigations: Repository<RiskMitigation>,
    @InjectRepository(RiskIncident) private readonly incidents: Repository<RiskIncident>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async getSummary(organizationId: string) {
    const [total, byStatus, bySeverity, byCategory] = await Promise.all([
      this.risks.count({ where: { organization_id: organizationId } }),
      this.risks
        .createQueryBuilder('r')
        .select('r.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('r.organization_id = :org', { org: organizationId })
        .groupBy('r.status')
        .getRawMany(),
      this.risks
        .createQueryBuilder('r')
        .select('r.severity', 'severity')
        .addSelect('COUNT(*)', 'count')
        .where('r.organization_id = :org', { org: organizationId })
        .groupBy('r.severity')
        .getRawMany(),
      this.risks
        .createQueryBuilder('r')
        .select('r.category', 'category')
        .addSelect('COUNT(*)', 'count')
        .where('r.organization_id = :org', { org: organizationId })
        .groupBy('r.category')
        .getRawMany(),
    ]);

    const criticalOpen = await this.risks.count({
      where: {
        organization_id: organizationId,
        severity: 'critical',
        status: 'identified',
      },
    });

    return {
      total_risks: total,
      critical_open: criticalOpen,
      by_status: byStatus,
      by_severity: bySeverity,
      by_category: byCategory,
    };
  }

  async list(organizationId: string, query: RiskQueryDto) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const skip = (page - 1) * limit;

    const qb = this.risks.createQueryBuilder('r').where('r.organization_id = :org', { org: organizationId });

    if (query.q) {
      qb.andWhere('(r.title ILIKE :q OR r.description ILIKE :q)', { q: `%${query.q}%` });
    }

    if (query.status?.length) {
      qb.andWhere('r.status = ANY(:statuses)', { statuses: query.status });
    }

    if (query.category?.length) {
      qb.andWhere('r.category = ANY(:categories)', { categories: query.category });
    }

    if (query.severity?.length) {
      qb.andWhere('r.severity = ANY(:severities)', { severities: query.severity });
    }

    const sortBy = query.sort_by ?? 'created_at';
    const sortOrder = query.sort_order ?? 'DESC';
    qb.orderBy(`r.${sortBy}`, sortOrder as 'ASC' | 'DESC');

    qb.skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
    };
  }

  async getById(organizationId: string, id: string) {
    const risk = await this.risks.findOne({
      where: { id, organization_id: organizationId },
      relations: ['mitigations', 'incidents'],
    });
    if (!risk) throw new NotFoundException('Risk not found');
    return risk;
  }

  async create(organizationId: string, actor: Actor, dto: CreateRiskDto) {
    if (dto.category !== undefined && !RISK_CATEGORIES.includes(dto.category)) {
      throw new BadRequestException('Invalid risk category');
    }

    if (dto.status !== undefined && !RISK_STATUSES.includes(dto.status)) {
      throw new BadRequestException('Invalid risk status');
    }

    if (dto.severity !== undefined && !RISK_SEVERITIES.includes(dto.severity)) {
      throw new BadRequestException('Invalid severity');
    }

    if (dto.likelihood !== undefined && !RISK_LIKELIHOODS.includes(dto.likelihood)) {
      throw new BadRequestException('Invalid likelihood');
    }

    const riskNumber = await this.generateRiskNumber(organizationId);

    const severity = dto.severity ?? 'medium';
    const likelihood = dto.likelihood ?? 'possible';
    const riskScore = computeRiskScore(severity, likelihood);

    const risk = this.risks.create({
      organization_id: organizationId,
      risk_number: riskNumber,
      title: dto.title,
      description: dto.description ?? '',
      category: dto.category ?? 'operational',
      status: dto.status ?? 'identified',
      severity,
      likelihood,
      risk_score: dto.risk_score ?? riskScore,
      owner: dto.owner ?? null,
      risk_owner_email: dto.risk_owner_email ?? null,
      identified_date: dto.identified_date ? new Date(dto.identified_date) : new Date(),
      assessment_date: dto.assessment_date ? new Date(dto.assessment_date) : null,
      target_resolution_date: dto.target_resolution_date ? new Date(dto.target_resolution_date) : null,
      impact_description: dto.impact_description ?? '',
      mitigation_plan: dto.mitigation_plan ?? '',
      contingency_plan: dto.contingency_plan ?? '',
      early_warning_indicators: dto.early_warning_indicators ?? '',
      is_mitigated: dto.is_mitigated ?? false,
      residual_score: dto.residual_score ?? 0,
      created_by: actor.id ?? actor.user_id ?? null,
      updated_by: actor.id ?? actor.user_id ?? null,
      internal_notes: dto.internal_notes ?? '',
    });

    const saved = await this.risks.save(risk);

    const mitigationEntities = (dto.mitigations ?? []).map((m, idx) =>
      this.mitigations.create({
        risk_id: saved.id,
        title: m.title,
        description: m.description ?? '',
        owner: m.owner ?? null,
        due_date: m.due_date ? new Date(m.due_date) : null,
        status: m.status ?? 'planned',
        progress_percent: m.progress_percent ?? 0,
      }),
    );

    const incidentEntities = (dto.incidents ?? []).map((i, idx) =>
      this.incidents.create({
        risk_id: saved.id,
        incident_number: `INC-${riskNumber}-${String(idx + 1).padStart(3, '0')}`,
        title: i.title,
        description: i.description ?? '',
        severity: i.severity ?? 'medium',
        status: 'reported',
        incident_date: i.incident_date ? new Date(i.incident_date) : new Date(),
        reported_by: i.reported_by ?? null,
        impact: i.impact ?? '',
      }),
    );

    await this.mitigations.save(mitigationEntities);
    await this.incidents.save(incidentEntities);

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id ?? actor.user_id,
      resource_type: 'risk',
      resource_id: saved.id,
      action: 'create',
      metadata: { risk_number: riskNumber, title: dto.title, severity, actor_name: actor.user_id },
    });

    await this.webhooks?.dispatchEvent?.(organizationId, 'risk.created', {
      organization_id: organizationId,
      risk_id: saved.id,
      risk_number: riskNumber,
      actor_id: actor.id,
    });

    return this.getById(organizationId, saved.id);
  }

  async update(organizationId: string, actor: Actor, id: string, dto: UpdateRiskDto) {
    const risk = await this.risks.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!risk) throw new NotFoundException('Risk not found');

    if (dto.category !== undefined && !RISK_CATEGORIES.includes(dto.category)) {
      throw new BadRequestException('Invalid risk category');
    }
    if (dto.status !== undefined && !RISK_STATUSES.includes(dto.status)) {
      throw new BadRequestException('Invalid risk status');
    }
    if (dto.severity !== undefined && !RISK_SEVERITIES.includes(dto.severity)) {
      throw new BadRequestException('Invalid severity');
    }
    if (dto.likelihood !== undefined && !RISK_LIKELIHOODS.includes(dto.likelihood)) {
      throw new BadRequestException('Invalid likelihood');
    }

    const severity = dto.severity ?? risk.severity;
    const likelihood = dto.likelihood ?? risk.likelihood;

    Object.assign(risk, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.category !== undefined && { category: dto.category }),
      ...(dto.status !== undefined && { status: dto.status }),
      ...(dto.severity !== undefined && { severity: dto.severity }),
      ...(dto.likelihood !== undefined && { likelihood: dto.likelihood }),
      ...(dto.risk_score !== undefined && { risk_score: dto.risk_score }),
      ...(dto.owner !== undefined && { owner: dto.owner }),
      ...(dto.risk_owner_email !== undefined && { risk_owner_email: dto.risk_owner_email }),
      ...(dto.target_resolution_date !== undefined && {
        target_resolution_date: new Date(dto.target_resolution_date),
      }),
      ...(dto.impact_description !== undefined && { impact_description: dto.impact_description }),
      ...(dto.mitigation_plan !== undefined && { mitigation_plan: dto.mitigation_plan }),
      ...(dto.contingency_plan !== undefined && { contingency_plan: dto.contingency_plan }),
      ...(dto.internal_notes !== undefined && { internal_notes: dto.internal_notes }),
      severity,
      likelihood,
      risk_score: dto.risk_score ?? computeRiskScore(severity, likelihood),
      updated_by: actor.id ?? actor.user_id ?? null,
    });

    if (dto.status === 'resolved') {
      risk.resolved_date = new Date();
    }

    const saved = await this.risks.save(risk);

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id ?? actor.user_id,
      resource_type: 'risk',
      resource_id: id,
      action: 'update',
      metadata: { changed_fields: Object.keys(dto), actor_name: actor.user_id },
    });

    return this.getById(organizationId, id);
  }

  async remove(organizationId: string, actor: Actor, id: string) {
    const risk = await this.risks.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!risk) throw new NotFoundException('Risk not found');

    await this.risks.remove(risk);

    await this.audit.log({
      organization_id: organizationId,
      actor_user_id: actor.id ?? actor.user_id,
      resource_type: 'risk',
      resource_id: id,
      action: 'delete',
      metadata: { risk_number: risk.risk_number, title: risk.title, actor_name: actor.user_id },
    });

    await this.webhooks?.dispatchEvent?.(organizationId, 'risk.deleted', {
      organization_id: organizationId,
      risk_id: id,
      actor_id: actor.id,
    });

    return { deleted: true, id };
  }

  private async generateRiskNumber(organizationId: string): Promise<string> {
    const count = await this.risks.count({ where: { organization_id: organizationId } });
    return `RISK-${String(count + 1).padStart(6, '0')}`;
  }
}
