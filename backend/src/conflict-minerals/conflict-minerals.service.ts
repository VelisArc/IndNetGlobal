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
import { DecisionRegisterService } from '../decision-register/decision-register.service';
import {
  ConflictMineralsReport,
  CONFLICT_MINERALS,
  CM_REPORT_STATUS,
  CmRiskLevel,
  SmelterRecord,
  SupplierSurvey,
} from './entities/conflict-minerals-report.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class ConflictMineralsService {
  private readonly logger = new Logger(ConflictMineralsService.name);

  constructor(
    @InjectRepository(ConflictMineralsReport)
    private readonly repo: Repository<ConflictMineralsReport>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
    @Optional() private readonly decisions?: DecisionRegisterService,
  ) {}

  async list(
    orgId: string,
    filters: { status?: string; reportYear?: number; page: number; limit: number },
  ) {
    const qb = this.repo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('r.status = :status', { status: filters.status });
    if (filters.reportYear)
      qb.andWhere('r.report_year = :year', { year: filters.reportYear });
    const [reports, total] = await qb
      .orderBy('r.report_year', 'DESC')
      .addOrderBy('r.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      reports,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async create(
    actor: any,
    body: {
      report_year: number;
      rtin?: string;
      products_in_scope?: number;
      minerals_in_scope?: Partial<Record<string, boolean>>;
      notes?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['report_year']);
    const reportYear = requireNumber(body.report_year, 'report_year', {
      min: 2000,
      max: 2100,
      required: true,
    })!;

    const minerals: Record<string, boolean> = {};
    for (const m of CONFLICT_MINERALS) {
      minerals[m] = body.minerals_in_scope?.[m] ?? true;
    }

    const saved = await this.repo.save(
      this.repo.create({
        organization_id: orgId,
        report_number: `CMRT-${reportYear}-${Date.now().toString(36).toUpperCase()}`,
        report_year: Math.trunc(reportYear),
        status: 'draft',
        rtin: requireString(body.rtin, 'rtin', { max: 120 }) || null,
        products_in_scope: Math.trunc(
          requireNumber(body.products_in_scope ?? 0, 'products_in_scope', { min: 0 })!,
        ),
        minerals_in_scope: minerals as any,
        notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict_minerals.report_create',
      resource_type: 'conflict_minerals_report',
      resource_id: saved.id,
      metadata: { report_number: saved.report_number, report_year: reportYear },
    });

    return saved;
  }

  async get(orgId: string, id: string) {
    const report = await this.repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!report) throw new NotFoundException('Conflict minerals report not found');
    return report;
  }

  private recomputeMetrics(report: ConflictMineralsReport) {
    const surveys = report.supplier_surveys || [];
    const smelters = report.smelters || [];

    const responded = surveys.filter((s) => s.responded).length;
    const conformant = smelters.filter((s) => s.conformant).length;
    const nonConformant = smelters.length - conformant;

    report.suppliers_surveyed = surveys.length;
    report.suppliers_responded = responded;
    report.smelters_identified = smelters.length;
    report.smelters_conformant = conformant;
    report.smelters_non_conformant = nonConformant;
    report.response_rate = surveys.length
      ? round2((responded / surveys.length) * 100)
      : 0;
    report.conformance_rate = smelters.length
      ? round2((conformant / smelters.length) * 100)
      : 0;

    // Risk model: low conformance + low response => high risk.
    const conformanceGap = 100 - report.conformance_rate;
    const responseGap = 100 - report.response_rate;
    const score = round2(conformanceGap * 0.6 + responseGap * 0.4);
    report.risk_score = score;
    report.risk_level = this.riskLevel(score);
  }

  private riskLevel(score: number): CmRiskLevel {
    if (score >= 60) return 'critical';
    if (score >= 40) return 'high';
    if (score >= 20) return 'moderate';
    return 'low';
  }

  async addSurvey(
    orgId: string,
    id: string,
    actor: any,
    body: SupplierSurvey,
  ) {
    const report = await this.get(orgId, id);
    if (report.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived report');
    }
    requireFields(body as any, ['supplier_name', 'mineral']);
    const mineral = requireEnum(body.mineral, 'mineral', CONFLICT_MINERALS);
    const survey: SupplierSurvey = {
      supplier_name: requireString(body.supplier_name, 'supplier_name', {
        min: 2,
        max: 200,
      })!,
      supplier_id: body.supplier_id || null,
      mineral,
      responded: Boolean(body.responded),
      response_date: body.response_date || null,
      cmrt_version: body.cmrt_version || null,
      risk_flag: Boolean(body.risk_flag),
    };
    report.supplier_surveys = [...(report.supplier_surveys || []), survey];
    this.recomputeMetrics(report);
    if (report.status === 'draft') report.status = 'collecting';
    report.version += 1;
    const saved = await this.repo.save(report);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict_minerals.survey_add',
      resource_type: 'conflict_minerals_report',
      resource_id: saved.id,
      metadata: { supplier: survey.supplier_name, mineral },
    });
    return saved;
  }

  async addSmelter(
    orgId: string,
    id: string,
    actor: any,
    body: SmelterRecord,
  ) {
    const report = await this.get(orgId, id);
    if (report.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived report');
    }
    requireFields(body as any, ['smelter_name', 'mineral', 'country']);
    const mineral = requireEnum(body.mineral, 'mineral', CONFLICT_MINERALS);
    const smelter: SmelterRecord = {
      smelter_name: requireString(body.smelter_name, 'smelter_name', {
        min: 2,
        max: 200,
      })!,
      mineral,
      country: requireString(body.country, 'country', { min: 2, max: 60 })!,
      conformant: Boolean(body.conformant),
      rmap_audited: Boolean(body.rmap_audited),
      last_audit_date: body.last_audit_date || null,
    };
    report.smelters = [...(report.smelters || []), smelter];
    this.recomputeMetrics(report);
    report.version += 1;
    const saved = await this.repo.save(report);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'conflict_minerals.smelter_add',
      resource_type: 'conflict_minerals_report',
      resource_id: saved.id,
      metadata: { smelter: smelter.smelter_name, conformant: smelter.conformant },
    });
    return saved;
  }

  async transition(
    orgId: string,
    id: string,
    actor: any,
    target: 'analysis' | 'filed' | 'archived',
  ) {
    const report = await this.get(orgId, id);
    const allowed: Record<string, string[]> = {
      analysis: ['collecting', 'draft'],
      filed: ['analysis', 'collecting'],
      archived: ['filed', 'analysis', 'collecting', 'draft'],
    };
    if (!allowed[target].includes(report.status)) {
      throw new BadRequestException(
        `Cannot transition from ${report.status} to ${target}`,
      );
    }
    if (target === 'filed' && report.suppliers_surveyed === 0) {
      throw new BadRequestException(
        'Cannot file a report with zero supplier surveys',
      );
    }
    report.status = requireEnum(target, 'status', CM_REPORT_STATUS);
    if (target === 'filed') report.filed_at = new Date();
    report.version += 1;
    const saved = await this.repo.save(report);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `conflict_minerals.report_${target}`,
      resource_type: 'conflict_minerals_report',
      resource_id: saved.id,
      metadata: {},
    });
    await this.webhooks?.dispatchEvent(orgId, `conflict_minerals.report_${target}`, {
      report_id: saved.id,
      report_number: saved.report_number,
    });
    if (
      (target === 'analysis' || target === 'filed') &&
      ['high', 'critical'].includes(saved.risk_level) &&
      this.decisions
    ) {
      try {
        await this.decisions.createDecision(
          { organization_id: orgId, id: actor?.id || saved.created_by || null },
          {
            reference: `CMRT-${saved.id.slice(0, 32)}`,
            title: `Remediate ${saved.risk_level} conflict minerals risk (${saved.report_number})`,
            category: 'compliance',
            impact: saved.risk_level === 'critical' ? 'critical' : 'high',
            question: `How should non-conformant smelters and unverified suppliers in ${saved.report_number} (${saved.report_year}) be remediated?`,
            context: `Conformance rate ${saved.conformance_rate}%, response rate ${saved.response_rate}%, non-conformant smelters ${saved.smelters_non_conformant}.`,
            linked_records: [{ type: 'conflict_minerals_report', id: saved.id }],
            metadata: {
              report_id: saved.id,
              report_number: saved.report_number,
              report_year: saved.report_year,
              risk_score: saved.risk_score,
              risk_level: saved.risk_level,
            },
          },
        );
      } catch (err) {
        this.logger.warn(
          `Decision record for conflict minerals report ${saved.id} was not created: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
    return saved;
  }

  async exportCmrt(orgId: string, id: string) {
    const report = await this.get(orgId, id);
    const smelters = report.smelters || [];
    const surveys = report.supplier_surveys || [];
    const byMineral: Record<string, { smelters: number; conformant: number; surveys: number; responded: number }> = {};

    for (const mineral of CONFLICT_MINERALS) {
      const mSmelters = smelters.filter((s) => s.mineral === mineral);
      const mSurveys = surveys.filter((s) => s.mineral === mineral);
      byMineral[mineral] = {
        smelters: mSmelters.length,
        conformant: mSmelters.filter((s) => s.conformant).length,
        surveys: mSurveys.length,
        responded: mSurveys.filter((s) => s.responded).length,
      };
    }

    return {
      schema: 'RMI-CMRT-6.4',
      generated_at: new Date().toISOString(),
      report_id: report.id,
      report_number: report.report_number,
      report_year: report.report_year,
      status: report.status,
      rtin: report.rtin,
      minerals_in_scope: report.minerals_in_scope,
      risk_score: Number(report.risk_score || 0),
      risk_level: report.risk_level,
      conformance_rate: Number(report.conformance_rate || 0),
      response_rate: Number(report.response_rate || 0),
      by_mineral: byMineral,
      smelters,
      supplier_surveys: surveys,
    };
  }

  async summary(orgId: string) {
    const rows = await this.repo.find({ where: { organization_id: orgId } });
    const byStatus: Record<string, number> = {};
    const byRisk: Record<string, number> = {};
    let totalResponseRate = 0;
    let totalConformance = 0;
    for (const r of rows) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      byRisk[r.risk_level] = (byRisk[r.risk_level] || 0) + 1;
      totalResponseRate += Number(r.response_rate);
      totalConformance += Number(r.conformance_rate);
    }
    const n = rows.length || 1;
    return {
      total_reports: rows.length,
      by_status: byStatus,
      by_risk_level: byRisk,
      avg_response_rate: round2(totalResponseRate / n),
      avg_conformance_rate: round2(totalConformance / n),
      high_risk_reports: rows.filter((r) =>
        ['high', 'critical'].includes(r.risk_level),
      ).length,
      latest_year: rows.reduce((m, r) => Math.max(m, r.report_year), 0),
    };
  }
}
