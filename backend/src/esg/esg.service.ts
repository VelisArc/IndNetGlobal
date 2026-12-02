import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { validateGST } from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  DATA_QUALITY_LEVELS,
  defaultScopeForActivity,
  EMISSION_ACTIVITY_TYPES,
  EMISSION_MODES,
  EMISSION_UNITS,
  FUEL_KINDS,
  computeEmissions,
  freightTonneKm,
  listEmissionFactors,
  matchEmissionFactor,
} from './esg-emission-factor.util';
import {
  EmissionRecord,
  EMISSION_SCOPES,
} from './entities/emission-record.entity';
import {
  EsgTarget,
  ESG_TARGET_STATUSES,
  ESG_TARGET_TYPES,
  isValidPeriod,
} from './entities/esg-target.entity';
import {
  EsgCertification,
  ESG_ASSESSMENT_STATUSES,
  SupplierEsgAssessment,
} from './entities/supplier-esg-assessment.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Maximum kgCO2e an operator may override a reference factor to. */
const MAX_OVERRIDE_FACTOR = 10000;
const RECORD_SEQUENCE_BITS = 4;
const EMISSION_RECORD_LIMIT = 500;
const ASSESSMENT_LIMIT = 200;
const TARGET_REFRESH_LIMIT = 100;

const FREIGHT_MODES = ['road', 'rail', 'air', 'sea'] as const;
type FreightMode = (typeof FREIGHT_MODES)[number];

export const ESG_FACTOR_DISCLAIMER =
  'Emission factors in this report are public reference values (DEFRA, GLEC Framework, CEA CO2 baseline database) provided for planning and internal comparison. They are indicative only, have not been verified against this organisation\'s audited activity data, and must be replaced with audited, site- or supplier-specific factors before any figure is used for external reporting, regulatory submission, financing disclosure or certification. IndNetGlobal makes no assurance or certification claim over the figures shown.';

interface PeriodRange {
  start: Date;
  end: Date;
}

@Injectable()
export class EsgService {
  constructor(
    @InjectRepository(EmissionRecord)
    private readonly emissionRepo: Repository<EmissionRecord>,
    @InjectRepository(SupplierEsgAssessment)
    private readonly assessmentRepo: Repository<SupplierEsgAssessment>,
    @InjectRepository(EsgTarget)
    private readonly targetRepo: Repository<EsgTarget>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Summary
  // ============================================================

  async getSummary(orgId: string, revenueProxy = 10_000_000) {
    const proxy = Number.isFinite(Number(revenueProxy)) && Number(revenueProxy) > 0
      ? Number(revenueProxy)
      : 10_000_000;

    const [records, assessments, targets] = await Promise.all([
      this.emissionRepo.find({ where: { organization_id: orgId }, take: EMISSION_RECORD_LIMIT }),
      this.assessmentRepo.find({
        where: { organization_id: orgId },
        take: ASSESSMENT_LIMIT,
      }),
      this.targetRepo.find({ where: { organization_id: orgId }, take: TARGET_REFRESH_LIMIT }),
    ]);

    const totalEmissions = round2(
      records.reduce((sum, r) => sum + Number(r.emissions_kgco2e || 0), 0),
    );
    const byScope: Record<string, number> = { scope1: 0, scope2: 0, scope3: 0 };
    const byMode: Record<string, number> = {};
    for (const record of records) {
      const scope = String(record.scope || 'scope1');
      byScope[scope] = round2((byScope[scope] || 0) + Number(record.emissions_kgco2e || 0));
      const mode = String(record.mode || 'other');
      byMode[mode] = round2((byMode[mode] || 0) + Number(record.emissions_kgco2e || 0));
    }

    const since90d = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const recordsLast90Days = records.filter(
      (r) => this.recordTimestamp(r).getTime() >= since90d.getTime(),
    ).length;

    const overallScores = assessments.map((a) => Number(a.overall_score || 0));
    const averageSupplierScore = overallScores.length
      ? round2(overallScores.reduce((s, v) => s + v, 0) / overallScores.length)
      : 0;

    return {
      revenue_proxy: round2(proxy),
      emissions: {
        total_kgco2e: totalEmissions,
        total_tonneco2e: round2(totalEmissions / 1000),
        by_scope: byScope,
        by_mode: byMode,
        record_count: records.length,
        records_last_90_days: recordsLast90Days,
        kgco2e_per_crore_revenue:
          proxy > 0 ? round2((totalEmissions / (proxy / 10_000_000)) * 100) / 100 : 0,
      },
      suppliers: {
        assessment_count: assessments.length,
        approved_count: assessments.filter((a) => a.status === 'approved').length,
        average_overall_score: averageSupplierScore,
        average_environment_score: this.averageScore(assessments, 'environment_score'),
        average_social_score: this.averageScore(assessments, 'social_score'),
        average_governance_score: this.averageScore(assessments, 'governance_score'),
        average_renewable_energy_pct: this.averageScore(assessments, 'renewable_energy_pct'),
        average_waste_recycled_pct: this.averageScore(assessments, 'waste_recycled_pct'),
      },
      targets: {
        total: targets.length,
        on_track: targets.filter((t) => t.status === 'on_track').length,
        at_risk: targets.filter((t) => t.status === 'at_risk').length,
        off_track: targets.filter((t) => t.status === 'off_track').length,
        achieved: targets.filter((t) => t.status === 'achieved').length,
        average_progress_pct: targets.length
          ? round2(
              targets.reduce((s, t) => s + Number(t.progress_pct || 0), 0) / targets.length,
            )
          : 0,
      },
      monthly_series: this.buildMonthlySeries(records, 12),
    };
  }

  listEmissionFactors() {
    return listEmissionFactors();
  }

  // ============================================================
  // Emission records
  // ============================================================

  async listEmissions(
    orgId: string,
    filters: { scope?: string; mode?: string; period?: string } = {},
  ) {
    const qb = this.emissionRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });

    if (filters.scope && EMISSION_SCOPES.includes(filters.scope as any)) {
      qb.andWhere('e.scope = :scope', { scope: filters.scope });
    }
    if (filters.mode && EMISSION_MODES.includes(filters.mode as any)) {
      qb.andWhere('e.mode = :mode', { mode: filters.mode });
    }
    const range = this.periodRange(filters.period);
    if (range) {
      qb.andWhere('e.recorded_at BETWEEN :start AND :end', {
        start: range.start,
        end: range.end,
      });
    }

    const rows = await qb
      .orderBy('e.recorded_at', 'DESC')
      .addOrderBy('e.created_at', 'DESC')
      .take(EMISSION_RECORD_LIMIT)
      .getMany();

    return rows.map((row) => this.decorateEmission(row));
  }

  async recordEmission(
    actor: any,
    body: {
      scope?: string;
      activity_type: string;
      mode: string;
      activity_value: number;
      activity_unit: string;
      emission_factor?: number;
      fuel_type?: string;
      data_quality?: string;
      notes?: string;
      recorded_at?: string;
    },
  ) {
    const orgId = actor.organization_id;
    const activityType = requireActivityType(body.activity_type);
    const mode = requireEmissionMode(body.mode);
    const unit = requireActivityUnit(body.activity_unit);
    const dataQuality = requireDataQuality(body.data_quality);
    const activityValue = requireActivityValue(body.activity_value);
    const scope = body.scope
      ? this.requireEnumValue(body.scope, EMISSION_SCOPES, 'scope')
      : defaultScopeForActivity(activityType);

    // A caller may name the fuel kind as the mode (mode=diesel) or send the
    // canonical mode with an explicit fuel_type.
    const fuelType = (FUEL_KINDS as readonly string[]).includes(mode)
      ? mode
      : body.fuel_type;

    const override = this.resolveOverrideFactor(body.emission_factor);
    const computation = computeEmissions(activityType, mode, activityValue, unit, fuelType);

    const emissionFactor = override ?? computation.emission_factor;
    const emissions = round2(computation.converted_value * emissionFactor);

    const recordNumber = await this.nextRecordNumber(orgId, 'EMI');
    const saved = await this.emissionRepo.save(
      this.emissionRepo.create({
        organization_id: orgId,
        record_number: recordNumber,
        scope,
        activity_type: activityType,
        mode: computation.canonical_mode,
        activity_value: round2(activityValue),
        activity_unit: unit,
        emission_factor: override ?? computation.emission_factor,
        factor_unit: computation.factor_unit,
        emissions_kgco2e: emissions,
        data_quality: dataQuality,
        notes: this.trimNote(body.notes),
        recorded_at: optionalTimestamp(body.recorded_at) ?? new Date(),
        version: 1,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.emission_recorded',
      resource_type: 'esg_emission_record',
      resource_id: saved.id,
      metadata: {
        record_number: saved.record_number,
        scope: saved.scope,
        activity_type: saved.activity_type,
        activity_value: saved.activity_value,
        activity_unit: saved.activity_unit,
        emission_factor: saved.emission_factor,
        factor_unit: saved.factor_unit,
        emissions_kgco2e: saved.emissions_kgco2e,
        data_quality: saved.data_quality,
        factor_overridden: override !== null,
        factor_source: computation.source,
      },
    });

    const detail = this.decorateEmission(saved);
    await this.webhooks?.dispatchEvent(orgId, 'esg.emission_recorded', {
      record_id: saved.id,
      record_number: saved.record_number,
      scope: saved.scope,
      activity_type: saved.activity_type,
      activity_detail: detail.activity_detail,
      emissions_kgco2e: saved.emissions_kgco2e,
      emission_factor: saved.emission_factor,
      factor_unit: saved.factor_unit,
      data_quality: saved.data_quality,
    });

    return detail;
  }

  async recordFreightEmission(
    actor: any,
    body: {
      origin: string;
      destination: string;
      actual_weight_kg: number;
      distance_km: number;
      mode: FreightMode;
      scope?: string;
      data_quality?: string;
      notes?: string;
      recorded_at?: string;
    },
  ) {
    const orgId = actor.organization_id;
    const origin = requireFreightEndpoint(body.origin, 'origin');
    const destination = requireFreightEndpoint(body.destination, 'destination');
    const mode = this.requireEnumValue(body.mode, FREIGHT_MODES, 'mode') as FreightMode;
    const weightKg = requireActivityValue(body.actual_weight_kg);
    const distanceKm = requireActivityValue(body.distance_km);
    const dataQuality = requireDataQuality(body.data_quality);
    const scope = body.scope
      ? this.requireEnumValue(body.scope, EMISSION_SCOPES, 'scope')
      : 'scope3';

    const tonneKm = freightTonneKm(weightKg, distanceKm);
    const computation = computeEmissions('freight', mode, tonneKm, 'tonne_km');
    const recordNumber = await this.nextRecordNumber(orgId, 'FRT');

    const routeNote = `Freight ${origin} → ${destination} · ${weightKg} kg · ${distanceKm} km · ${round2(tonneKm)} tonne-km`;

    const saved = await this.emissionRepo.save(
      this.emissionRepo.create({
        organization_id: orgId,
        record_number: recordNumber,
        scope,
        activity_type: 'freight',
        mode: computation.canonical_mode,
        activity_value: round2(tonneKm),
        activity_unit: 'tonne_km',
        emission_factor: computation.emission_factor,
        factor_unit: computation.factor_unit,
        emissions_kgco2e: computation.emissions_kgco2e,
        data_quality: dataQuality,
        notes: body.notes
          ? `${routeNote} · ${this.trimNote(body.notes)}`
          : routeNote,
        recorded_at: optionalTimestamp(body.recorded_at) ?? new Date(),
        version: 1,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.emission_recorded',
      resource_type: 'esg_emission_record',
      resource_id: saved.id,
      metadata: {
        record_number: saved.record_number,
        origin,
        destination,
        actual_weight_kg: weightKg,
        distance_km: distanceKm,
        tonne_km: round2(tonneKm),
        mode: saved.mode,
        emissions_kgco2e: saved.emissions_kgco2e,
      },
    });

    const detail = this.decorateEmission(saved);
    await this.webhooks?.dispatchEvent(orgId, 'esg.emission_recorded', {
      record_id: saved.id,
      record_number: saved.record_number,
      scope: saved.scope,
      activity_type: 'freight',
      origin,
      destination,
      actual_weight_kg: weightKg,
      distance_km: distanceKm,
      tonne_km: round2(tonneKm),
      emissions_kgco2e: saved.emissions_kgco2e,
      data_quality: saved.data_quality,
    });

    return {
      ...detail,
      freight: {
        origin,
        destination,
        actual_weight_kg: weightKg,
        distance_km: distanceKm,
        tonne_km: round2(tonneKm),
      },
    };
  }

  async deleteEmission(actor: any, id: string) {
    const orgId = actor.organization_id;
    const record = await this.emissionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!record) throw new NotFoundException('Emission record not found');

    await this.emissionRepo.remove(record);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.emission_deleted',
      resource_type: 'esg_emission_record',
      resource_id: record.id,
      metadata: {
        record_number: record.record_number,
        emissions_kgco2e: record.emissions_kgco2e,
      },
    });
    return { deleted: true, id: record.id, record_number: record.record_number };
  }

  // ============================================================
  // Supplier ESG assessments
  // ============================================================

  async listAssessments(
    orgId: string,
    filters: { status?: string; q?: string } = {},
  ): Promise<SupplierEsgAssessment[]> {
    const qb = this.assessmentRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });

    if (filters.status && ESG_ASSESSMENT_STATUSES.includes(filters.status as any)) {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(a.supplier_name) LIKE :term OR LOWER(a.supplier_gstin) LIKE :term OR LOWER(a.assessor) LIKE :term)',
        { term },
      );
    }

    return qb
      .orderBy('a.assessment_date', 'DESC')
      .addOrderBy('a.overall_score', 'DESC')
      .take(ASSESSMENT_LIMIT)
      .getMany();
  }

  async createAssessment(
    actor: any,
    body: {
      supplier_name: string;
      supplier_gstin?: string;
      assessment_date: string;
      period?: string;
      environment_score: number;
      /** Accept both the snake_case wire format and the legacy camelCase. */
      social_score?: number;
      governance_score?: number;
      socialScore?: number;
      governanceScore?: number;
      certifications?: EsgCertification[];
      carbon_intensity?: number;
      renewable_energy_pct?: number;
      waste_recycled_pct?: number;
      assessor?: string;
      notes?: string;
    },
  ): Promise<SupplierEsgAssessment> {
    const orgId = actor.organization_id;
    const supplierName = requireString(body.supplier_name, 'supplier_name', {
      min: 2,
      max: 300,
      required: true,
    });
    const gstin = this.optionalGstin(body.supplier_gstin);
    const assessmentDate = requireDateString(body.assessment_date, 'assessment_date');
    const environmentScore = requireScore(body.environment_score, 'environment_score');
    const socialScore = requireScore(
      body.social_score ?? body.socialScore,
      'social_score',
    );
    const governanceScore = requireScore(
      body.governance_score ?? body.governanceScore,
      'governance_score',
    );

    const certifications = this.sanitizeCertifications(body.certifications);
    const carbonIntensity = this.optionalPositiveNumber(
      body.carbon_intensity,
      'carbon_intensity',
      1_000_000,
    );
    const renewablePct = requirePercentage(
      body.renewable_energy_pct ?? 0,
      'renewable_energy_pct',
    );
    const wastePct = requirePercentage(body.waste_recycled_pct ?? 0, 'waste_recycled_pct');

    const saved = await this.assessmentRepo.save(
      this.assessmentRepo.create({
        organization_id: orgId,
        supplier_name: supplierName,
        supplier_gstin: gstin,
        assessment_date: assessmentDate,
        period: optionalPeriod(body.period),
        environment_score: environmentScore,
        social_score: socialScore,
        governance_score: governanceScore,
        overall_score: this.computeOverallScore(
          environmentScore,
          socialScore,
          governanceScore,
        ),
        status: 'draft',
        certifications,
        carbon_intensity: carbonIntensity,
        renewable_energy_pct: renewablePct,
        waste_recycled_pct: wastePct,
        assessor: optionalTrimmed(body.assessor, 160),
        notes: this.trimNote(body.notes),
        version: 1,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.assessment_created',
      resource_type: 'esg_supplier_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_name: saved.supplier_name,
        assessment_date: saved.assessment_date,
        overall_score: saved.overall_score,
        certifications: saved.certifications.length,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'esg.assessment_created', {
      assessment_id: saved.id,
      supplier_name: saved.supplier_name,
      assessment_date: saved.assessment_date,
      overall_score: saved.overall_score,
      status: saved.status,
    });

    return saved;
  }

  async updateAssessment(
    actor: any,
    id: string,
    body: {
      supplier_name?: string;
      supplier_gstin?: string;
      period?: string;
      environment_score?: number;
      /** Accept both the snake_case wire format and the legacy camelCase. */
      social_score?: number;
      governance_score?: number;
      socialScore?: number;
      governanceScore?: number;
      certifications?: EsgCertification[];
      carbon_intensity?: number;
      renewable_energy_pct?: number;
      waste_recycled_pct?: number;
      assessor?: string;
      notes?: string;
    },
  ): Promise<SupplierEsgAssessment> {
    const orgId = actor.organization_id;
    const assessment = await this.assessmentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Supplier ESG assessment not found');

    if (body.supplier_name !== undefined) {
      assessment.supplier_name = requireString(
        body.supplier_name,
        'supplier_name',
        { min: 2, max: 300, required: true },
      );
    }
    if (body.supplier_gstin !== undefined) {
      assessment.supplier_gstin = this.optionalGstin(body.supplier_gstin);
    }
    if (body.period !== undefined) {
      assessment.period = optionalPeriod(body.period);
    }
    if (body.environment_score !== undefined) {
      assessment.environment_score = requireScore(
        body.environment_score,
        'environment_score',
      );
    }
    if (body.social_score !== undefined || body.socialScore !== undefined) {
      // Writes the `social_score` column; both wire formats are accepted.
      assessment.social_score = requireScore(
        body.social_score ?? body.socialScore,
        'social_score',
      );
    }
    if (body.governance_score !== undefined || body.governanceScore !== undefined) {
      assessment.governance_score = requireScore(
        body.governance_score ?? body.governanceScore,
        'governance_score',
      );
    }
    if (body.certifications !== undefined) {
      assessment.certifications = this.sanitizeCertifications(body.certifications);
    }
    if (body.carbon_intensity !== undefined) {
      assessment.carbon_intensity = this.optionalPositiveNumber(
        body.carbon_intensity,
        'carbon_intensity',
        1_000_000,
      );
    }
    if (body.renewable_energy_pct !== undefined) {
      assessment.renewable_energy_pct = requirePercentage(
        body.renewable_energy_pct,
        'renewable_energy_pct',
      );
    }
    if (body.waste_recycled_pct !== undefined) {
      assessment.waste_recycled_pct = requirePercentage(
        body.waste_recycled_pct,
        'waste_recycled_pct',
      );
    }
    if (body.assessor !== undefined) {
      assessment.assessor = optionalTrimmed(body.assessor, 160);
    }
    if (body.notes !== undefined) {
      assessment.notes = this.trimNote(body.notes);
    }

    assessment.overall_score = this.computeOverallScore(
      assessment.environment_score,
      assessment.social_score,
      assessment.governance_score,
    );
    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.assessment_updated',
      resource_type: 'esg_supplier_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_name: saved.supplier_name,
        overall_score: saved.overall_score,
        version: saved.version,
      },
    });

    return saved;
  }

  async approveAssessment(actor: any, id: string): Promise<SupplierEsgAssessment> {
    const orgId = actor.organization_id;
    const assessment = await this.assessmentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Supplier ESG assessment not found');
    if (assessment.status === 'approved') {
      throw new ConflictException('Assessment is already approved');
    }
    if (assessment.overall_score <= 0) {
      throw new BadRequestException(
        'An assessment with no E/S/G scores cannot be approved',
      );
    }

    assessment.status = 'approved';
    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.assessment_approved',
      resource_type: 'esg_supplier_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_name: saved.supplier_name,
        overall_score: saved.overall_score,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'esg.assessment_approved', {
      assessment_id: saved.id,
      supplier_name: saved.supplier_name,
      overall_score: saved.overall_score,
      approved_by: actor.id || null,
    });

    return saved;
  }

  async verifyCertification(
    actor: any,
    id: string,
    body: { certification_index: number; verified: boolean; valid_until?: string },
  ): Promise<SupplierEsgAssessment> {
    const orgId = actor.organization_id;
    const assessment = await this.assessmentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!assessment) throw new NotFoundException('Supplier ESG assessment not found');

    const resolvedIndex = Math.round(
      requireNumberValue(body.certification_index, 'certification_index', 0),
    );

    const certifications = Array.isArray(assessment.certifications)
      ? assessment.certifications.slice()
      : [];
    if (!certifications.length || resolvedIndex >= certifications.length) {
      throw new BadRequestException(
        `certification_index must reference a certification on this assessment (0–${Math.max(certifications.length - 1, 0)})`,
      );
    }
    if (typeof body.verified !== 'boolean') {
      throw new BadRequestException('verified must be a boolean');
    }

    certifications[resolvedIndex] = {
      ...certifications[resolvedIndex],
      verified: body.verified,
      valid_until: body.valid_until
        ? requireDateString(body.valid_until, 'valid_until')
        : certifications[resolvedIndex].valid_until,
    };
    assessment.certifications = certifications;
    assessment.version += 1;
    const saved = await this.assessmentRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.certification_verified',
      resource_type: 'esg_supplier_assessment',
      resource_id: saved.id,
      metadata: {
        supplier_name: saved.supplier_name,
        certification_index: resolvedIndex,
        verified: body.verified,
        valid_until: certifications[resolvedIndex].valid_until,
      },
    });

    return saved;
  }

  // ============================================================
  // Targets
  // ============================================================

  async listTargets(orgId: string): Promise<EsgTarget[]> {
    const qb = this.targetRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });
    return qb
      .orderBy('t.target_period', 'ASC')
      .addOrderBy('t.created_at', 'DESC')
      .take(TARGET_REFRESH_LIMIT)
      .getMany();
  }

  async createTarget(
    actor: any,
    body: {
      title: string;
      target_type: string;
      /** Accept both the snake_case wire format and the legacy camelCase. */
      baseline_value?: number;
      target_value?: number;
      baselineValue?: number;
      targetValue?: number;
      baseline_period: string;
      target_period: string;
      unit: string;
      owner?: string;
      notes?: string;
    },
  ): Promise<EsgTarget> {
    const orgId = actor.organization_id;
    const title = requireString(body.title, 'title', {
      min: 2,
      max: 300,
      required: true,
    });
    const targetType = this.requireEnumValue(
      body.target_type,
      ESG_TARGET_TYPES,
      'target_type',
    );
    const baselineValue = requireNumberValue(
      body.baseline_value ?? body.baselineValue,
      'baseline_value',
      0,
    );
    const targetValue = requireNumberValue(
      body.target_value ?? body.targetValue,
      'target_value',
      0,
    );
    const baselinePeriod = requirePeriod(body.baseline_period, 'baseline_period');
    const targetPeriod = requirePeriod(body.target_period, 'target_period');
    const unit = requireString(body.unit, 'unit', {
      min: 1,
      max: 40,
      required: true,
    })!;

    if (!(targetPeriod > baselinePeriod)) {
      throw new BadRequestException(
        `target_period (${targetPeriod}) must be after baseline_period (${baselinePeriod})`,
      );
    }
    this.assertTargetDirection(targetType, baselineValue, targetValue);

    const saved = await this.targetRepo.save(
      this.targetRepo.create({
        organization_id: orgId,
        title,
        target_type: targetType,
        baseline_value: round2(baselineValue),
        baseline_period: baselinePeriod,
        target_value: round2(targetValue),
        target_period: targetPeriod,
        unit,
        status: 'on_track',
        progress_pct: 0,
        owner: optionalTrimmed(body.owner, 160),
        notes: this.trimNote(body.notes),
        version: 1,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.target_created',
      resource_type: 'esg_target',
      resource_id: saved.id,
      metadata: {
        title: saved.title,
        target_type: saved.target_type,
        baseline_period: saved.baseline_period,
        target_period: saved.target_period,
      },
    });

    return saved;
  }

  async updateTarget(
    actor: any,
    id: string,
    body: {
      title?: string;
      target_type?: string;
      /** Accept both the snake_case wire format and the legacy camelCase. */
      baseline_value?: number;
      target_value?: number;
      baselineValue?: number;
      targetValue?: number;
      baseline_period?: string;
      target_period?: string;
      unit?: string;
      status?: string;
      owner?: string;
      notes?: string;
    },
  ): Promise<EsgTarget> {
    const orgId = actor.organization_id;
    const target = await this.targetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!target) throw new NotFoundException('ESG target not found');

    if (body.title !== undefined) {
      target.title = requireString(body.title, 'title', {
        min: 2,
        max: 300,
        required: true,
      })!;
    }
    if (body.target_type !== undefined) {
      target.target_type = this.requireEnumValue(
        body.target_type,
        ESG_TARGET_TYPES,
        'target_type',
      );
    }
    if (body.baseline_value !== undefined || body.baselineValue !== undefined) {
      target.baseline_value = round2(
        requireNumberValue(body.baseline_value ?? body.baselineValue, 'baseline_value', 0),
      );
    }
    if (body.baseline_period !== undefined) {
      target.baseline_period = requirePeriod(body.baseline_period, 'baseline_period');
    }
    if (body.target_value !== undefined || body.targetValue !== undefined) {
      target.target_value = round2(
        requireNumberValue(body.target_value ?? body.targetValue, 'target_value', 0),
      );
    }
    if (body.target_period !== undefined) {
      target.target_period = requirePeriod(body.target_period, 'target_period');
    }
    if (body.unit !== undefined) {
      target.unit = requireString(body.unit, 'unit', {
        min: 1,
        max: 40,
        required: true,
      })!;
    }
    if (body.status !== undefined) {
      target.status = this.requireEnumValue(body.status, ESG_TARGET_STATUSES, 'status');
    }
    if (body.owner !== undefined) {
      target.owner = optionalTrimmed(body.owner, 160);
    }
    if (body.notes !== undefined) {
      target.notes = this.trimNote(body.notes);
    }

    if (!(target.target_period > target.baseline_period)) {
      throw new BadRequestException(
        `target_period (${target.target_period}) must be after baseline_period (${target.baseline_period})`,
      );
    }
    this.assertTargetDirection(target.target_type, target.baseline_value, target.target_value);

    target.version += 1;
    const saved = await this.targetRepo.save(target);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.target_updated',
      resource_type: 'esg_target',
      resource_id: saved.id,
      metadata: {
        title: saved.title,
        status: saved.status,
        version: saved.version,
      },
    });

    return saved;
  }

  /**
   * Recompute one target's progress from the latest measured metric.
   *
   * Runs inside a transaction so the metric read, the progress write and the
   * status change land together — a half-refreshed target would misreport the
   * programme to exactly the audience that is trying to fix it.
   */
  async refreshTarget(actor: any, id: string): Promise<EsgTarget> {
    const orgId = actor.organization_id;
    const existing = await this.targetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!existing) throw new NotFoundException('ESG target not found');
    const previousStatus = existing.status;

    const saved = await this.dataSource.transaction((manager) =>
      this.applyTargetRefresh(manager, orgId, id),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.target_refreshed',
      resource_type: 'esg_target',
      resource_id: saved.id,
      metadata: {
        title: saved.title,
        status: saved.status,
        progress_pct: saved.progress_pct,
      },
    });

    if (saved.status !== previousStatus) {
      await this.webhooks?.dispatchEvent(orgId, 'esg.target_status_changed', {
        target_id: saved.id,
        title: saved.title,
        target_type: saved.target_type,
        previous_status: previousStatus,
        status: saved.status,
        progress_pct: saved.progress_pct,
        target_period: saved.target_period,
      });
    }

    return saved;
  }

  async refreshAllTargets(actor: any): Promise<{ refreshed: number; targets: EsgTarget[] }> {
    const orgId = actor.organization_id;
    const targets = await this.targetRepo.find({
      where: { organization_id: orgId },
      order: { target_period: 'ASC' },
      take: TARGET_REFRESH_LIMIT,
    });

    const refreshed: EsgTarget[] = [];
    for (const target of targets) {
      refreshed.push(
        await this.dataSource.transaction((manager) =>
          this.applyTargetRefresh(manager, orgId, target.id),
        ),
      );
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'esg.target_refreshed_all',
      resource_type: 'esg_target',
      resource_id: orgId,
      metadata: { refreshed: refreshed.length },
    });

    return { refreshed: refreshed.length, targets: refreshed };
  }

  // ============================================================
  // Report
  // ============================================================

  async getEsgReport(orgId: string) {
    const [records, assessments, targets] = await Promise.all([
      this.emissionRepo.find({
        where: { organization_id: orgId },
        take: EMISSION_RECORD_LIMIT,
      }),
      this.assessmentRepo.find({
        where: { organization_id: orgId },
        take: ASSESSMENT_LIMIT,
      }),
      this.targetRepo.find({
        where: { organization_id: orgId },
        take: TARGET_REFRESH_LIMIT,
      }),
    ]);

    const totalEmissions = round2(
      records.reduce((sum, r) => sum + Number(r.emissions_kgco2e || 0), 0),
    );

    const byScope: Record<string, number> = { scope1: 0, scope2: 0, scope3: 0 };
    const byMode: Record<
      string,
      { mode: string; emissions_kgco2e: number; activity_value: number; records: number }
    > = {};
    for (const record of records) {
      const scope = String(record.scope || 'scope1');
      byScope[scope] = round2((byScope[scope] || 0) + Number(record.emissions_kgco2e || 0));
      const mode = String(record.mode || 'other');
      const bucket =
        byMode[mode] || { mode, emissions_kgco2e: 0, activity_value: 0, records: 0 };
      bucket.emissions_kgco2e = round2(
        bucket.emissions_kgco2e + Number(record.emissions_kgco2e || 0),
      );
      bucket.activity_value = round2(
        bucket.activity_value + Number(record.activity_value || 0),
      );
      bucket.records += 1;
      byMode[mode] = bucket;
    }

    const topSources = Object.values(byMode)
      .map((row) => ({
        ...row,
        intensity_kgco2e_per_unit:
          row.activity_value > 0
            ? round2(row.emissions_kgco2e / row.activity_value)
            : null,
      }))
      .sort((a, b) => b.emissions_kgco2e - a.emissions_kgco2e)
      .slice(0, 8);

    const leaderboard = assessments
      .map((a) => ({
        assessment_id: a.id,
        supplier_name: a.supplier_name,
        status: a.status,
        environment_score: a.environment_score,
        social_score: a.social_score,
        governance_score: a.governance_score,
        overall_score: a.overall_score,
        carbon_intensity: a.carbon_intensity,
        renewable_energy_pct: a.renewable_energy_pct,
        waste_recycled_pct: a.waste_recycled_pct,
        verified_certifications: (a.certifications || []).filter((c) => c.verified).length,
      }))
      .sort((a, b) => Number(b.overall_score) - Number(a.overall_score));

    const supplierIntensity = assessments
      .filter((a) => a.carbon_intensity !== null && a.carbon_intensity !== undefined)
      .map((a) => ({
        supplier_name: a.supplier_name,
        carbon_intensity: a.carbon_intensity,
        overall_score: a.overall_score,
        status: a.status,
      }))
      .sort((a, b) => Number(b.carbon_intensity) - Number(a.carbon_intensity))
      .slice(0, 10);

    return {
      report: 'sustainability_esg',
      organization_id: orgId,
      generated_at: new Date().toISOString(),
      period_covered: {
        from: records.length
          ? (this.earliest(records) as any)
          : null,
        to: records.length ? (this.latest(records) as any) : null,
      },
      emissions: {
        record_count: records.length,
        total_kgco2e: totalEmissions,
        total_tonneco2e: round2(totalEmissions / 1000),
        by_scope: byScope,
        top_sources_by_emissions: topSources,
      },
      suppliers: {
        assessment_count: assessments.length,
        approved_count: assessments.filter((a) => a.status === 'approved').length,
        average_overall_score: assessments.length
          ? round2(
              assessments.reduce((s, a) => s + Number(a.overall_score || 0), 0) /
                assessments.length,
            )
          : 0,
        leaderboard,
        top_by_carbon_intensity: supplierIntensity,
      },
      targets: targets.map((t) => ({
        target_id: t.id,
        title: t.title,
        target_type: t.target_type,
        baseline_period: t.baseline_period,
        baseline_value: t.baseline_value,
        target_period: t.target_period,
        target_value: t.target_value,
        unit: t.unit,
        status: t.status,
        progress_pct: t.progress_pct,
      })),
      emission_factor_sources: Array.from(
        new Set(
          records
            .map((r) => matchEmissionFactor(r.emission_factor, r.factor_unit))
            .filter((row) => row !== null)
            .map((row) => row!.source),
        ),
      ),
      disclaimer: ESG_FACTOR_DISCLAIMER,
    };
  }

  // ============================================================
  // Internals
  // ============================================================

  private averageScore(
    rows: SupplierEsgAssessment[],
    field: keyof SupplierEsgAssessment,
  ): number {
    if (!rows.length) return 0;
    const total = rows.reduce((sum, row) => sum + Number(row[field] || 0), 0);
    return round2(total / rows.length);
  }

  /** Notes are free text; trim and cap them so a payload cannot bloat the row. */
  private trimNote(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    if (!text) return null;
    return text.slice(0, 2000);
  }

  private recordTimestamp(record: EmissionRecord): Date {
    const stamp = record.recorded_at || record.created_at;
    return stamp instanceof Date ? stamp : new Date(stamp as any);
  }

  private buildMonthlySeries(records: EmissionRecord[], months: number) {
    const now = new Date();
    const buckets: { key: string; label: string; scope1: number; scope2: number; scope3: number; total: number }[] = [];
    for (let i = months - 1; i >= 0; i -= 1) {
      const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`;
      buckets.push({
        key,
        label: cursor.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
        scope1: 0,
        scope2: 0,
        scope3: 0,
        total: 0,
      });
    }
    const index = new Map(buckets.map((b) => [b.key, b]));
    for (const record of records) {
      const stamp = this.recordTimestamp(record);
      const key = `${stamp.getUTCFullYear()}-${String(stamp.getUTCMonth() + 1).padStart(2, '0')}`;
      const bucket = index.get(key);
      if (!bucket) continue;
      const value = Number(record.emissions_kgco2e || 0);
      const scope = String(record.scope || 'scope1');
      if (scope === 'scope1') bucket.scope1 = round2(bucket.scope1 + value);
      else if (scope === 'scope2') bucket.scope2 = round2(bucket.scope2 + value);
      else bucket.scope3 = round2(bucket.scope3 + value);
      bucket.total = round2(bucket.total + value);
    }
    return buckets;
  }

  private decorateEmission(record: EmissionRecord) {
    const matched = matchEmissionFactor(record.emission_factor, record.factor_unit);
    return {
      ...record,
      emissions_tonneco2e: round2(Number(record.emissions_kgco2e || 0) / 1000),
      activity_detail: matched ? matched.label : null,
      activity_detail_mode: matched ? matched.mode : null,
      factor_source: matched ? matched.source : null,
    };
  }

  /**
   * `<PREFIX>-<YYYYMMDD>-<4 digit sequence>`, unique per organisation.
   * Retries on the unique index rather than trusting a random draw.
   */
  private async nextRecordNumber(orgId: string, prefix: string): Promise<string> {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const sequence = Math.floor(
        10 ** (RECORD_SEQUENCE_BITS - 1) +
          Math.random() * 9 * 10 ** (RECORD_SEQUENCE_BITS - 1),
      );
      const candidate = `${prefix}-${day}-${String(sequence).padStart(RECORD_SEQUENCE_BITS, '0')}`;
      const existing = await this.emissionRepo.findOne({
        where: { organization_id: orgId, record_number: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException(
      'Could not allocate a unique emission record number; retry the request',
    );
  }

  private resolveOverrideFactor(raw: unknown): number | null {
    if (raw === undefined || raw === null || raw === '') return null;
    if (typeof raw !== 'number' && typeof raw !== 'string') {
      throw new BadRequestException('emission_factor must be a number');
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      throw new BadRequestException('emission_factor must be a finite number');
    }
    if (parsed <= 0) {
      throw new BadRequestException('emission_factor override must be greater than 0');
    }
    if (parsed > MAX_OVERRIDE_FACTOR) {
      throw new BadRequestException(
        `emission_factor override must be <= ${MAX_OVERRIDE_FACTOR}`,
      );
    }
    return Math.round(parsed * 1e6) / 1e6;
  }

  private requireEnumValue<T extends string>(
    value: unknown,
    allowed: readonly T[],
    field: string,
  ): T {
    if (typeof value !== 'string' || !allowed.includes(value as T)) {
      throw new BadRequestException(`${field} must be one of: ${allowed.join(', ')}`);
    }
    return value as T;
  }

  private optionalGstin(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null;
    const gstin = String(value).trim().toUpperCase();
    if (gstin.length !== 15 || !validateGST(gstin)) {
      throw new BadRequestException('supplier_gstin must be a valid 15-character GSTIN');
    }
    return gstin;
  }

  private optionalPositiveNumber(
    value: unknown,
    field: string,
    max: number,
  ): number | null {
    if (value === undefined || value === null || value === '') return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      throw new BadRequestException(`${field} must be a non-negative number`);
    }
    if (parsed > max) {
      throw new BadRequestException(`${field} must be <= ${max}`);
    }
    return Math.round(parsed * 10000) / 10000;
  }

  private sanitizeCertifications(raw: unknown): EsgCertification[] {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 25).map((cert, idx) => {
      const name = requireString(cert?.name, `certifications[${idx}].name`, {
        min: 1,
        max: 200,
        required: true,
      })!;
      const validUntil = requireDateString(
        cert?.valid_until ?? '',
        `certifications[${idx}].valid_until`,
      );
      return {
        name,
        issuer: optionalTrimmed(cert?.issuer, 200) || 'Unknown issuer',
        valid_until: validUntil,
        verified: cert?.verified === true,
      };
    });
  }

  private computeOverallScore(
    environmentScore: number,
    socialScore: number,
    governanceScore: number,
  ): number {
    return round2(0.4 * environmentScore + 0.3 * socialScore + 0.3 * governanceScore);
  }

  private assertTargetDirection(
    targetType: string,
    baselineValue: number,
    targetValue: number,
  ): void {
    const reductionTargets = ['emissions_reduction', 'waste_reduction'];
    if (reductionTargets.includes(targetType)) {
      if (!(targetValue < baselineValue)) {
        throw new BadRequestException(
          `${targetType} requires target_value below baseline_value`,
        );
      }
      return;
    }
    if (!(targetValue > baselineValue)) {
      throw new BadRequestException(
        `${targetType} requires target_value above baseline_value`,
      );
    }
  }

  private periodRange(period?: string): PeriodRange | null {
    if (!period || !period.trim()) return null;
    const value = period.trim();
    const yearMatch = /^(\d{4})$/.exec(value);
    const monthMatch = /^(\d{4})-(\d{2})$/.exec(value);
    const quarterMatch = /^(\d{4})-Q([1-4])$/.exec(value);
    const halfMatch = /^(\d{4})-H([1-2])$/.exec(value);

    const start = (y: number, m: number) => new Date(Date.UTC(y, m, 1));
    const endOf = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 1));

    if (yearMatch) {
      const year = Number(yearMatch[1]);
      return { start: start(year, 0), end: endOf(year, 12) };
    }
    if (monthMatch) {
      const year = Number(monthMatch[1]);
      const month = Number(monthMatch[2]) - 1;
      if (month < 0 || month > 11) return null;
      return { start: start(year, month), end: endOf(year, month) };
    }
    if (quarterMatch) {
      const year = Number(quarterMatch[1]);
      const month = (Number(quarterMatch[2]) - 1) * 3;
      return { start: start(year, month), end: endOf(year, month + 3) };
    }
    if (halfMatch) {
      const year = Number(halfMatch[1]);
      const month = (Number(halfMatch[2]) - 1) * 6;
      return { start: start(year, month), end: endOf(year, month + 6) };
    }
    return null;
  }

  private async measureTarget(
    manager: EntityManager,
    orgId: string,
    target: EsgTarget,
  ): Promise<{ current: number; higherIsBetter: boolean; metric: string }> {
    const emissionRepo = manager.getRepository(EmissionRecord);
    const assessmentRepo = manager.getRepository(SupplierEsgAssessment);

    if (target.target_type === 'emissions_reduction') {
      const range = this.periodRange(target.target_period);
      const all = await emissionRepo.find({
        where: { organization_id: orgId },
        take: EMISSION_RECORD_LIMIT,
      });
      const scoped = range
        ? all.filter(
            (r) =>
              this.recordTimestamp(r) >= range.start &&
              this.recordTimestamp(r) < range.end,
          )
        : all;
      const source = scoped.length ? scoped : all;
      const total = source.reduce((sum, r) => sum + Number(r.emissions_kgco2e || 0), 0);
      return {
        current: round2(total),
        higherIsBetter: false,
        metric: 'kgCO2e emitted inside the target period',
      };
    }

    if (target.target_type === 'renewable_energy') {
      const assessments = await assessmentRepo.find({
        where: { organization_id: orgId },
        take: ASSESSMENT_LIMIT,
      });
      const latest = [...assessments].sort((a, b) =>
        String(b.assessment_date).localeCompare(String(a.assessment_date)),
      )[0];
      return {
        current: latest ? round2(Number(latest.renewable_energy_pct || 0)) : 0,
        higherIsBetter: true,
        metric: 'renewable energy share (%) on the most recent supplier assessment',
      };
    }

    if (target.target_type === 'waste_reduction') {
      const assessments = await assessmentRepo.find({
        where: { organization_id: orgId },
        take: ASSESSMENT_LIMIT,
      });
      const latest = [...assessments].sort((a, b) =>
        String(b.assessment_date).localeCompare(String(a.assessment_date)),
      )[0];
      return {
        current: latest ? round2(Number(latest.waste_recycled_pct || 0)) : 0,
        higherIsBetter: true,
        metric: 'recycled share of waste (%) on the most recent supplier assessment',
      };
    }

    const assessments = await assessmentRepo.find({
      where: { organization_id: orgId },
      take: ASSESSMENT_LIMIT,
    });
    const suppliers = new Set(assessments.map((a) => a.supplier_name.toLowerCase()));
    const covered = new Set(
      assessments
        .filter((a) => a.status === 'approved')
        .map((a) => a.supplier_name.toLowerCase()),
    );
    return {
      current: suppliers.size
        ? round2((covered.size / suppliers.size) * 100)
        : 0,
      higherIsBetter: true,
      metric: 'share of assessed suppliers with an approved ESG assessment (%)',
    };
  }

  private async applyTargetRefresh(
    manager: EntityManager,
    orgId: string,
    id: string,
  ): Promise<EsgTarget> {
    const targetRepo = manager.getRepository(EsgTarget);
    const target = await targetRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!target) throw new NotFoundException('ESG target not found');

    const measured = await this.measureTarget(manager, orgId, target);

    const baseline = Number(target.baseline_value || 0);
    const goal = Number(target.target_value || 0);
    const span = measured.higherIsBetter ? goal - baseline : baseline - goal;
    const gained = measured.higherIsBetter
      ? measured.current - baseline
      : baseline - measured.current;
    const rawProgress = span > 0 ? (gained / span) * 100 : 0;
    const progress = round2(Math.min(100, Math.max(0, rawProgress)));

    const achieved = measured.higherIsBetter
      ? measured.current >= goal
      : measured.current <= goal;

    const status: EsgTarget['status'] = achieved
      ? 'achieved'
      : progress >= 70
        ? 'on_track'
        : progress >= 40
          ? 'at_risk'
          : 'off_track';

    target.progress_pct = achieved ? 100 : progress;
    target.status = status;
    target.version += 1;
    return targetRepo.save(target);
  }

  private earliest(records: EmissionRecord[]): string | null {
    if (!records.length) return null;
    const stamps = records.map((r) => this.recordTimestamp(r).getTime());
    return new Date(Math.min(...stamps)).toISOString();
  }

  private latest(records: EmissionRecord[]): string | null {
    if (!records.length) return null;
    const stamps = records.map((r) => this.recordTimestamp(r).getTime());
    return new Date(Math.max(...stamps)).toISOString();
  }
}

function requireActivityType(value: unknown): string {
  if (typeof value !== 'string' || !EMISSION_ACTIVITY_TYPES.includes(value as any)) {
    throw new BadRequestException(
      `activity_type must be one of: ${EMISSION_ACTIVITY_TYPES.join(', ')}`,
    );
  }
  return value;
}

/**
 * A transport mode, or a fuel kind. Fuel kinds are accepted in the same slot
 * so an operator can record `mode: "diesel"` directly; the record persists the
 * canonical mode and the resolved factor identifies the fuel.
 */
function requireEmissionMode(value: unknown): string {
  const allowed: readonly string[] = [...EMISSION_MODES, ...FUEL_KINDS];
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new BadRequestException(
      `mode must be one of: ${EMISSION_MODES.join(', ')} (fuel: ${FUEL_KINDS.join(', ')})`,
    );
  }
  return value;
}

function requireActivityUnit(value: unknown): string {
  if (typeof value !== 'string' || !(EMISSION_UNITS as readonly string[]).includes(value)) {
    throw new BadRequestException(
      `activity_unit must be one of: ${EMISSION_UNITS.join(', ')}`,
    );
  }
  return value;
}

function requireDataQuality(value: unknown): string {
  if (value === undefined || value === null || value === '') return 'calculated';
  if (typeof value !== 'string' || !(DATA_QUALITY_LEVELS as readonly string[]).includes(value)) {
    throw new BadRequestException(
      `data_quality must be one of: ${DATA_QUALITY_LEVELS.join(', ')}`,
    );
  }
  return value;
}

function requireActivityValue(value: unknown): number {
  if (value === undefined || value === null || value === '') {
    throw new BadRequestException('activity_value is required');
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new BadRequestException('activity_value must be a finite number');
  }
  if (parsed < 0) {
    throw new BadRequestException('activity_value must be >= 0');
  }
  return parsed;
}

function requireScore(value: unknown, field: string): number {
  if (value === undefined || value === null || value === '') {
    throw new BadRequestException(`${field} is required`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new BadRequestException(`${field} must be a finite number`);
  }
  if (parsed < 0 || parsed > 100) {
    throw new BadRequestException(`${field} must be between 0 and 100`);
  }
  return Math.round(parsed * 100) / 100;
}

function requirePercentage(value: unknown, field: string): number {
  if (value === undefined || value === null || value === '') return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new BadRequestException(`${field} must be a finite number`);
  }
  if (parsed < 0 || parsed > 100) {
    throw new BadRequestException(`${field} must be between 0 and 100`);
  }
  return Math.round(parsed * 100) / 100;
}

function requireNumberValue(value: unknown, field: string, min: number): number {
  if (value === undefined || value === null || value === '') {
    throw new BadRequestException(`${field} is required`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new BadRequestException(`${field} must be a finite number`);
  }
  if (parsed < min) {
    throw new BadRequestException(`${field} must be >= ${min}`);
  }
  return parsed;
}

function requireString(value: unknown, field: string, options: { min: number; max: number; required: boolean }): string {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (options.required) throw new BadRequestException(`${field} is required`);
    return '';
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length < options.min) {
    throw new BadRequestException(`${field} must be at least ${options.min} characters`);
  }
  if (trimmed.length > options.max) {
    throw new BadRequestException(`${field} must be at most ${options.max} characters`);
  }
  return trimmed;
}

function requireDateString(value: unknown, field: string): string {
  if (value === undefined || value === null || value === '') {
    throw new BadRequestException(`${field} must be a valid date`);
  }
  const date = new Date(value as string);
  if (!Number.isFinite(date.getTime())) {
    throw new BadRequestException(`${field} must be a valid date`);
  }
  return date.toISOString().slice(0, 10);
}

function requirePeriod(value: unknown, field: string): string {
  const period = requireString(value, field, { min: 4, max: 8, required: true });
  if (!isValidPeriod(period)) {
    throw new BadRequestException(
      `${field} must look like 2024, 2024-Q1, 2024-H2 or 2024-11`,
    );
  }
  return period;
}

function optionalPeriod(value: unknown): string | null {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return null;
  }
  return requirePeriod(value, 'period');
}

function optionalTrimmed(value: unknown, max: number): string | null {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  return String(value).trim().slice(0, max);
}

function optionalTimestamp(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value as string);
  if (!Number.isFinite(date.getTime())) {
    throw new BadRequestException('recorded_at must be a valid date');
  }
  return date;
}

function requireFreightEndpoint(value: unknown, field: string): string {
  return requireString(value, field, { min: 1, max: 160, required: true });
}
