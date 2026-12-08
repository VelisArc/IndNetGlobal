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
  PcfAssessment,
  PCF_STANDARD,
  PCF_STATUS,
  PcfLifeCycleStage,
  PcfAllocationRule,
} from './entities/pcf-assessment.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;

const DEFAULT_STAGES: PcfLifeCycleStage['stage'][] = [
  'raw_material',
  'manufacturing',
  'distribution',
  'use_phase',
  'end_of_life',
];

@Injectable()
export class ProductCarbonFootprintService {
  private readonly logger = new Logger(ProductCarbonFootprintService.name);

  constructor(
    @InjectRepository(PcfAssessment)
    private readonly repo: Repository<PcfAssessment>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async list(
    orgId: string,
    filters: {
      status?: string;
      standard?: string;
      productCode?: string;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.repo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.standard) qb.andWhere('p.standard = :std', { std: filters.standard });
    if (filters.productCode)
      qb.andWhere('LOWER(p.product_code) LIKE :pc', { pc: `%${filters.productCode.toLowerCase()}%` });
    const [assessments, total] = await qb
      .orderBy('p.created_at', 'DESC')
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
      product_code: string;
      product_name: string;
      product_description?: string;
      standard?: string;
      functional_unit_quantity?: number;
      functional_unit?: string;
      assessment_date?: string | null;
      valid_until?: string | null;
      notes?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['product_code', 'product_name']);
    const standard = requireEnum(
      body.standard ?? 'ghg_protocol',
      'standard',
      PCF_STANDARD,
    );

    const saved = await this.repo.save(
      this.repo.create({
        organization_id: orgId,
        assessment_number: `PCF-${Date.now().toString(36).toUpperCase()}`,
        product_code: requireString(body.product_code, 'product_code', {
          min: 2,
          max: 80,
        })!,
        product_name: requireString(body.product_name, 'product_name', {
          min: 2,
          max: 200,
        })!,
        product_description: requireString(body.product_description, 'product_description', {
          max: 2000,
        }) || null,
        standard,
        status: 'draft',
        functional_unit_quantity: requireNumber(
          body.functional_unit_quantity ?? 1,
          'functional_unit_quantity',
          { min: 0.0001 },
        )!,
        functional_unit: requireString(body.functional_unit ?? 'unit', 'functional_unit', {
          min: 2,
          max: 40,
        })!,
        assessment_date: body.assessment_date || null,
        valid_until: body.valid_until || null,
        notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.assessment_create',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: {
        assessment_number: saved.assessment_number,
        product_code: saved.product_code,
        standard,
      },
    });
    return saved;
  }

  async get(orgId: string, id: string) {
    const assessment = await this.repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('PCF assessment not found');
    return assessment;
  }

  async addLifeCycleStage(
    orgId: string,
    id: string,
    actor: any,
    body: {
      stage: PcfLifeCycleStage['stage'];
      emissions_tco2e: number;
      methodology?: string;
      data_quality?: number;
    },
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['stage', 'emissions_tco2e']);
    const stage = requireEnum(body.stage, 'stage', DEFAULT_STAGES) as PcfLifeCycleStage['stage'];
    const emissions = requireNumber(body.emissions_tco2e, 'emissions_tco2e', {
      min: 0,
      required: true,
    })!;

    const lcs: PcfLifeCycleStage = {
      stage,
      emissions_tco2e: round4(emissions),
      methodology: body.methodology
        ? String(body.methodology).slice(0, 500)
        : undefined,
      data_quality: body.data_quality
        ? Math.trunc(requireNumber(body.data_quality, 'data_quality', { min: 1, max: 5 })!)
        : undefined,
    };

    // Replace existing stage or add new
    const existingIdx = (assessment.life_cycle_stages || []).findIndex(
      (s) => s.stage === stage,
    );
    const stages = [...(assessment.life_cycle_stages || [])];
    if (existingIdx >= 0) {
      stages[existingIdx] = lcs;
    } else {
      stages.push(lcs);
    }
    assessment.life_cycle_stages = stages;
    this.recomputeTotals(assessment);
    assessment.status = 'calculated';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.stage_add',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: { stage, emissions_tco2e: lcs.emissions_tco2e },
    });
    return saved;
  }

  async addAllocationRule(
    orgId: string,
    id: string,
    actor: any,
    body: PcfAllocationRule,
  ) {
    const assessment = await this.get(orgId, id);
    if (assessment.status === 'archived') {
      throw new BadRequestException('Cannot edit an archived assessment');
    }
    requireFields(body as any, ['basis', 'factor']);
    const basis = requireEnum(body.basis, 'basis', [
      'mass',
      'energy',
      'economic',
      'physical',
      'hybrid',
    ] as const);
    const factor = requireNumber(body.factor, 'factor', { min: 0, max: 1 })!;
    const rule: PcfAllocationRule = {
      basis,
      factor: round4(factor),
      description: body.description
        ? String(body.description).slice(0, 500)
        : undefined,
    };
    assessment.allocation_rules = [...(assessment.allocation_rules || []), rule];
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.allocation_add',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: { basis, factor },
    });
    return saved;
  }

  private recomputeTotals(assessment: PcfAssessment) {
    const stages = assessment.life_cycle_stages || [];
    const cradleToGate = stages
      .filter((s) =>
        ['raw_material', 'manufacturing', 'distribution'].includes(s.stage),
      )
      .reduce((a, s) => a + Number(s.emissions_tco2e || 0), 0);
    const cradleToGrave = stages.reduce(
      (a, s) => a + Number(s.emissions_tco2e || 0),
      0,
    );
    assessment.total_cradle_to_gate_tco2e = round4(cradleToGate);
    assessment.total_cradle_to_grave_tco2e = round4(cradleToGrave);
    // Data quality score = average of stage data_quality (1-5)
    const dqValues = stages.filter((s) => s.data_quality).map((s) => s.data_quality!);
    assessment.data_quality_score =
      dqValues.length > 0
        ? round2(dqValues.reduce((a, v) => a + v, 0) / dqValues.length)
        : 0;
  }

  async recalculate(orgId: string, id: string, actor: any) {
    const assessment = await this.get(orgId, id);
    this.recomputeTotals(assessment);
    assessment.status = 'calculated';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.recalculate',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: {
        cradle_to_gate: saved.total_cradle_to_gate_tco2e,
        cradle_to_grave: saved.total_cradle_to_grave_tco2e,
      },
    });
    return saved;
  }

  async verify(orgId: string, id: string, actor: any, body: { verifier: string }) {
    const assessment = await this.get(orgId, id);
    if (assessment.status !== 'calculated') {
      throw new BadRequestException('Only calculated assessments can be verified');
    }
    requireFields(body as any, ['verifier']);
    assessment.status = 'verified';
    assessment.verifier = requireString(body.verifier, 'verifier', {
      min: 2,
      max: 120,
    })!;
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.verify',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: { verifier: saved.verifier },
    });
    await this.webhooks?.dispatchEvent(orgId, 'pcf.verified', {
      assessment_id: saved.id,
      assessment_number: saved.assessment_number,
    });
    return saved;
  }

  async publish(orgId: string, id: string, actor: any) {
    const assessment = await this.get(orgId, id);
    if (assessment.status !== 'verified') {
      throw new BadRequestException('Only verified assessments can be published');
    }
    assessment.status = 'published';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.publish',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: {},
    });
    await this.webhooks?.dispatchEvent(orgId, 'pcf.published', {
      assessment_id: saved.id,
      assessment_number: saved.assessment_number,
      product_code: saved.product_code,
      cradle_to_gate: saved.total_cradle_to_gate_tco2e,
      cradle_to_grave: saved.total_cradle_to_grave_tco2e,
    });
    return saved;
  }

  async archive(orgId: string, id: string, actor: any) {
    const assessment = await this.get(orgId, id);
    assessment.status = 'archived';
    assessment.version += 1;
    const saved = await this.repo.save(assessment);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'pcf.archive',
      resource_type: 'pcf_assessment',
      resource_id: saved.id,
      metadata: {},
    });
    return saved;
  }

  async summary(orgId: string) {
    const rows = await this.repo.find({ where: { organization_id: orgId } });
    const byStatus: Record<string, number> = {};
    const byStandard: Record<string, number> = {};
    let totalGate = 0;
    let totalGrave = 0;
    for (const p of rows) {
      byStatus[p.status] = (byStatus[p.status] || 0) + 1;
      byStandard[p.standard] = (byStandard[p.standard] || 0) + 1;
      totalGate += Number(p.total_cradle_to_gate_tco2e);
      totalGrave += Number(p.total_cradle_to_grave_tco2e);
    }
    return {
      total_assessments: rows.length,
      by_status: byStatus,
      by_standard: byStandard,
      total_cradle_to_gate_tco2e: round2(totalGate),
      total_cradle_to_grave_tco2e: round2(totalGrave),
      published_assessments: rows.filter((r) => r.status === 'published').length,
      verified_assessments: rows.filter((r) => r.status === 'verified').length,
    };
  }
}
