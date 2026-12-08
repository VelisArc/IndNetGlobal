import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  NatureRiskAssessment,
  NATURE_REALM,
  NATURE_RISK,
  TNPD_STATUS,
  NatureDependency,
  NatureImpact,
  NatureMetric,
} from './entities/nature-risk-assessment.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { NatureRisk, TnpdStatus } from './entities/nature-risk-assessment.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class NatureRiskService {
  private readonly logger = new Logger(NatureRiskService.name);

  constructor(
    @InjectRepository(NatureRiskAssessment)
    private readonly repo: Repository<NatureRiskAssessment>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async list(
    orgId: string,
    filters: {
      tnpdStatus?: string;
      primaryRealm?: string;
      overallRisk?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.repo
      .createQueryBuilder('n')
      .where('n.organization_id = :orgId', { orgId });
    if (filters.tnpdStatus)
      qb.andWhere('n.tnpd_status = :ts', { ts: filters.tnpdStatus });
    if (filters.primaryRealm)
      qb.andWhere('n.primary_realm = :pr', { pr: filters.primaryRealm });
    if (filters.overallRisk)
      qb.andWhere('n.overall_risk = :or', { or: filters.overallRisk });
    const [assessments, total] = await qb
      .orderBy('n.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      assessments,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async create(
    actor: any,
    body: {
      name: string;
      description?: string;
      primary_realm: string;
      realms_in_scope?: string[];
      location?: string;
      latitude?: number | null;
      longitude?: number | null;
      notes?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['name', 'primary_realm']);
    const primaryRealm = requireEnum(body.primary_realm, 'primary_realm', NATURE_REALM);

    const realms = Array.isArray(body.realms_in_scope)
      ? body.realms_in_scope.map((r) => requireEnum(r, 'realms_in_scope[]', NATURE_REALM))
      : [primaryRealm];

    const saved = await this.repo.save(
      this.repo.create({
        organization_id: orgId,
        assessment_number: `NATURE-${Date.now().toString(36).toUpperCase()}`,
        name: requireString(body.name, 'name', { min: 2, max: 200 })!,
        description: requireString(body.description, 'description', { max: 2000 }) || null,
        primary_realm: primaryRealm,
        realms_in_scope: realms,
        location: requireString(body.location, 'location', { max: 120 }) || null,
        latitude:
          body.latitude === undefined || body.latitude === null
            ? null
            : requireNumber(body.latitude, 'latitude', { min: -90, max: 90 })!,
        longitude:
          body.longitude === undefined || body.longitude === null
            ? null
            : requireNumber(body.longitude, 'longitude', { min: -180, max: 180 })!,
        notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'nature_risk.assessment_create',
      resource_type: 'nature_risk_assessment',
      resource_id: saved.id,
      metadata: {
        assessment_number: saved.assessment_number,
        primary_realm: saved.primary_realm,
      },
    });
    return saved;
  }

  async get(orgId: string, id: string) {
    const assessment = await this.repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Nature risk assessment not found');
    return assessment;
  }

  private levelToScore(level: string): number {
    const map: Record<string, number> = {
      none: 0,
      low: 10,
      medium: 30,
      high: 60,
      very_high: 90,
    };
    return map[level] ?? 0;
  }

  private computeScores(assessment: NatureRiskAssessment) {
    const dep = assessment.dependencies || [];
    const imp = assessment.impacts || [];

    const depScore = dep.length
      ? dep.reduce((a, d) => a + this.levelToScore(d.dependency_level), 0) / dep.length
      : 0;
    const impScore = imp.length
      ? imp.reduce((a, i) => a + this.levelToScore(i.impact_level), 0) / imp.length
      : 0;

    assessment.dependency_score = round2(depScore);
    assessment.impact_score = round2(impScore);
    assessment.risk_score = round2(depScore * 0.6 + impScore * 0.4);
    assessment.overall_risk = this.riskFromScore(assessment.risk_score);
  }

  private riskFromScore(score: number): 'critical' | 'high' | 'moderate' | 'low' {
    if (score >= 60) return 'critical';
    if (score >= 40) return 'high';
    if (score >= 20) return 'moderate';
    return 'low';
  }

  async addDependency(
    orgId: string,
    id: string,
    actor: any,
    body: NatureDependency,
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.tnpd_status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['ecosystem_service', 'realm', 'dependency_level']);
    const realm = requireEnum(body.realm, 'realm', NATURE_REALM);
    const level = requireEnum(body.dependency_level, 'dependency_level', [
      'none',
      'low',
      'medium',
      'high',
      'very_high',
    ] as const);

    const dep: NatureDependency = {
      ecosystem_service: requireString(body.ecosystem_service, 'ecosystem_service', {
        min: 2,
        max: 200,
      })!,
      realm,
      dependency_level: level,
      business_impact: body.business_impact
        ? String(body.business_impact).slice(0, 500)
        : undefined,
    };
    assessment.dependencies = [...(assessment.dependencies || []), dep];
    this.computeScores(assessment);
    if (assessment.tnpd_status === 'locate') assessment.tnpd_status = 'evaluate';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'nature_risk.dependency_add',
      resource_type: 'nature_risk_assessment',
      resource_id: saved.id,
      metadata: { service: dep.ecosystem_service, level },
    });
    return saved;
  }

  async addImpact(
    orgId: string,
    id: string,
    actor: any,
    body: NatureImpact,
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.tnpd_status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['driver', 'realm', 'impact_level']);
    const realm = requireEnum(body.realm, 'realm', NATURE_REALM);
    const level = requireEnum(body.impact_level, 'impact_level', [
      'none',
      'low',
      'medium',
      'high',
      'very_high',
    ] as const);

    const imp: NatureImpact = {
      driver: requireString(body.driver, 'driver', { min: 2, max: 200 })!,
      realm,
      impact_level: level,
      reversible: Boolean(body.reversible),
    };
    assessment.impacts = [...(assessment.impacts || []), imp];
    this.computeScores(assessment);
    if (assessment.tnpd_status === 'evaluate') assessment.tnpd_status = 'assess';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'nature_risk.impact_add',
      resource_type: 'nature_risk_assessment',
      resource_id: saved.id,
      metadata: { driver: imp.driver, level },
    });
    return saved;
  }

  async addMetric(
    orgId: string,
    id: string,
    actor: any,
    body: NatureMetric,
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.tnpd_status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['metric_name', 'value', 'unit']);
    const metric: NatureMetric = {
      metric_name: requireString(body.metric_name, 'metric_name', {
        min: 2,
        max: 200,
      })!,
      value: requireNumber(body.value, 'value', { required: true })!,
      unit: requireString(body.unit, 'unit', { min: 1, max: 40 })!,
      baseline: body.baseline !== undefined ? Number(body.baseline) : undefined,
      target: body.target !== undefined ? Number(body.target) : undefined,
    };
    assessment.metrics = [...(assessment.metrics || []), metric];
    if (assessment.tnpd_status === 'assess') assessment.tnpd_status = 'prepare';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'nature_risk.metric_add',
      resource_type: 'nature_risk_assessment',
      resource_id: saved.id,
      metadata: { metric: metric.metric_name, value: metric.value },
    });
    return saved;
  }

  async advance(
    orgId: string,
    id: string,
    actor: any,
    target: TnpdStatus,
  ) {
    const assessment = await this.get(orgId, id);
    const flow: Record<TnpdStatus, TnpdStatus[]> = {
      locate: ['locate'],
      evaluate: ['locate', 'evaluate'],
      assess: ['evaluate', 'assess'],
      prepare: ['assess', 'prepare'],
      disclose: ['prepare', 'disclose'],
      archived: ['disclose', 'prepare', 'assess', 'evaluate', 'locate'],
    };
    if (!flow[target].includes(assessment.tnpd_status)) {
      throw new BadRequestException(
        `Cannot advance from ${assessment.tnpd_status} to ${target}`,
      );
    }
    assessment.tnpd_status = target;
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `nature_risk.assessment_${target}`,
      resource_type: 'nature_risk_assessment',
      resource_id: saved.id,
      metadata: {},
    });
    await this.webhooks?.dispatchEvent(orgId, `nature_risk.assessment_${target}`, {
      assessment_id: saved.id,
      assessment_number: saved.assessment_number,
    });
    return saved;
  }

  async summary(orgId: string) {
    const rows = await this.repo.find({ where: { organization_id: orgId } });
    const byRealm: Record<string, number> = {};
    const byRisk: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let totalDep = 0;
    let totalImp = 0;
    let totalRisk = 0;
    for (const n of rows) {
      byRealm[n.primary_realm] = (byRealm[n.primary_realm] || 0) + 1;
      byRisk[n.overall_risk] = (byRisk[n.overall_risk] || 0) + 1;
      byStatus[n.tnpd_status] = (byStatus[n.tnpd_status] || 0) + 1;
      totalDep += Number(n.dependency_score);
      totalImp += Number(n.impact_score);
      totalRisk += Number(n.risk_score);
    }
    const count = rows.length || 1;
    return {
      total_assessments: rows.length,
      by_primary_realm: byRealm,
      by_overall_risk: byRisk,
      by_tnpd_status: byStatus,
      avg_dependency_score: round2(totalDep / count),
      avg_impact_score: round2(totalImp / count),
      avg_risk_score: round2(totalRisk / count),
      critical_assessments: rows.filter((r) => r.overall_risk === 'critical').length,
      disclose_ready: rows.filter((r) => r.tnpd_status === 'disclose').length,
    };
  }
}
