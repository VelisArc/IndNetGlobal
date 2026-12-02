import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  pickDefined,
  requireBoolean,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  PackagingApproval,
  APPROVAL_DECISIONS,
  ApprovalDecision,
  APPROVER_ROLES,
  ApproverRole,
  PackagingChange,
  CHANGE_REASONS,
  CHANGE_STATES,
  ChangeReason,
  ChangeState,
  PackagingMaterial,
  MATERIAL_CATEGORIES,
  MaterialCategory,
  DISPOSAL_EPR_CATEGORIES,
  DisposalEprCategory,
  PackagingSpec,
  PACKAGING_LEVELS,
  PackagingLevel,
  PACKAGING_SPEC_STATUSES,
  PackagingSpecStatus,
  PackagingTest,
  RegulationRule,
  REGULATIONS,
  REGULATION_STATUSES,
  Regulation,
  RegulationStatus,
  TEST_RESULTS,
  TEST_TYPES,
  PackagingTestResult,
  PackagingTestType,
} from './entities';
import {
  annualTonnage,
  ComplianceResult,
  complianceCheck,
  costDelta,
  epdGwpPerUnit,
  eprFeeAnnual,
  hasBlockingViolation,
  highestSeverity,
  istaVolumeScore,
  palletPatternFit,
  recyclabilityScore,
  round2,
  specRecyclabilityScore,
  testPassRate,
  unitLoadEfficiency,
  voidFillPct,
  volumeMm3,
} from './packaging-compliance-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const MAX_ROWS = 500;
const WILDCARD = '*';

const SPEC_TRANSITIONS: Record<PackagingSpecStatus, PackagingSpecStatus[]> = {
  draft: ['review', 'obsolete'],
  review: ['draft', 'approved', 'obsolete'],
  approved: ['active', 'obsolete'],
  active: ['obsolete'],
  obsolete: [],
};

const CHANGE_TRANSITIONS: Record<ChangeState, ChangeState[]> = {
  draft: ['submitted', 'rejected'],
  submitted: ['approved', 'rejected'],
  approved: ['activated', 'rolled_back'],
  rejected: ['draft'],
  activated: ['rolled_back'],
  rolled_back: [],
};

const APPROVAL_TRANSITIONS: Record<ApprovalDecision, ApprovalDecision[]> = {
  pending: ['approved', 'rejected'],
  approved: [],
  rejected: [],
};

export interface PackagingComplianceActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Packaging engineering and regulatory compliance: specifications, substrates,
 * declared regulations, distribution testing, artwork approval per market and
 * engineering change requests. A specification only activates when every
 * applicable mandatory regulation is satisfied and all distribution tests pass.
 */
@Injectable()
export class PackagingComplianceService {
  private readonly logger = new Logger(PackagingComplianceService.name);

  constructor(
    @InjectRepository(PackagingSpec)
    private readonly specs: Repository<PackagingSpec>,
    @InjectRepository(PackagingMaterial)
    private readonly materials: Repository<PackagingMaterial>,
    @InjectRepository(RegulationRule)
    private readonly rules: Repository<RegulationRule>,
    @InjectRepository(PackagingTest)
    private readonly tests: Repository<PackagingTest>,
    @InjectRepository(PackagingApproval)
    private readonly approvals: Repository<PackagingApproval>,
    @InjectRepository(PackagingChange)
    private readonly changes: Repository<PackagingChange>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async emit(
    org: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(
        `Packaging compliance event ${topic} could not be dispatched: ${String(error)}`,
      );
    }
  }

  private async log(
    actor: PackagingComplianceActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Packaging compliance audit ${action} failed: ${String(error)}`);
    }
  }

  private async specOrFail(org: string, id: string): Promise<PackagingSpec> {
    requireUuid(id, 'spec_id');
    const row = await this.specs.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Packaging specification not found');
    return row;
  }

  private async materialOrFail(org: string, id: string): Promise<PackagingMaterial> {
    requireUuid(id, 'material_id');
    const row = await this.materials.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Packaging material not found');
    return row;
  }

  private async ruleOrFail(org: string, id: string): Promise<RegulationRule> {
    requireUuid(id, 'rule_id');
    const row = await this.rules.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Regulation rule not found');
    return row;
  }

  private async testOrFail(org: string, id: string): Promise<PackagingTest> {
    requireUuid(id, 'test_id');
    const row = await this.tests.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Packaging test not found');
    return row;
  }

  private async approvalOrFail(
    org: string,
    id: string,
  ): Promise<PackagingApproval> {
    requireUuid(id, 'approval_id');
    const row = await this.approvals.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Artwork approval not found');
    return row;
  }

  private async changeOrFail(org: string, id: string): Promise<PackagingChange> {
    requireUuid(id, 'change_id');
    const row = await this.changes.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Packaging change request not found');
    return row;
  }

  private requireDateString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !DATE_RE.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    const time = new Date(`${value}T00:00:00Z`).getTime();
    if (!Number.isFinite(time)) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value;
  }

  /** Accept an array of codes or a comma separated list from a form post. */
  private toStringList(value: unknown, field: string, max = 40): string[] {
    if (value === undefined || value === null || value === '') return [];
    const raw: unknown[] = Array.isArray(value) ? value : [value];
    const out: string[] = [];
    for (const entry of raw) {
      if (entry === undefined || entry === null) continue;
      const text = String(entry).trim();
      if (!text) continue;
      for (const part of text.split(',')) {
        const trimmed = part.trim();
        if (!trimmed) continue;
        if (trimmed.length > 60) {
          throw new BadRequestException(`${field} entries must be at most 60 characters`);
        }
        if (out.length >= max) {
          throw new BadRequestException(`${field} accepts at most ${max} entries`);
        }
        if (!out.includes(trimmed)) out.push(trimmed);
      }
    }
    return out;
  }

  private optionalUuidList(value: unknown, field: string, max = 40): string[] {
    const list = this.toStringList(value, field, max);
    for (const entry of list) requireUuid(entry, field);
    return list;
  }

  private currencyOf(value: unknown, fallback = 'INR'): string {
    if (value === undefined || value === null || value === '') return fallback;
    const currency = String(value).trim().toUpperCase();
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException('currency must be a 3-letter code');
    }
    return currency;
  }

  private numberOrZero(value: unknown): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  // --------------------------------------------------- compliance evaluation

  /** Resolve the bill of materials of a specification, organisation scoped. */
  private async materialsFor(org: string, spec: PackagingSpec): Promise<PackagingMaterial[]> {
    const ids = Array.isArray(spec.material_ids) ? spec.material_ids : [];
    if (ids.length === 0) return [];
    const rows = await this.materials.find({
      where: { organization_id: org },
      take: MAX_ROWS,
    });
    return rows.filter((row) => ids.includes(row.id));
  }

  /** Active regulation obligations declared in the organisation. */
  private activeRules(org: string): Promise<RegulationRule[]> {
    return this.rules.find({
      where: { organization_id: org, status: 'active' as RegulationStatus },
      order: { created_at: 'ASC' },
      take: MAX_ROWS,
    });
  }

  /** Run the compliance engine for a specification. */
  async evaluateSpec(org: string, spec: PackagingSpec): Promise<ComplianceResult> {
    const [materials, rules] = await Promise.all([
      this.materialsFor(org, spec),
      this.activeRules(org),
    ]);
    return complianceCheck(
      {
        product_category: spec.product_category,
        markets: Array.isArray(spec.markets) ? spec.markets : [],
        food_contact: spec.food_contact,
        child_resistant: spec.child_resistant,
        recycled_content_target_pct: Number(spec.recycled_content_target_pct),
        evidence_codes: Array.isArray(spec.evidence_codes) ? spec.evidence_codes : [],
        materials: materials.map((material) => ({
          material_code: material.material_code,
          category: material.category,
          recycled_content_pct: Number(material.recycled_content_pct),
          recyclable: material.recyclable,
          food_contact_grade: material.food_contact_grade,
          certifications: Array.isArray(material.certifications)
            ? material.certifications
            : [],
        })),
      },
      rules.map((rule) => ({
        code: rule.rule_code,
        regulation: rule.regulation,
        jurisdiction: rule.jurisdiction,
        product_category: rule.product_category,
        market: rule.market,
        requirement: rule.requirement,
        mandatory: rule.mandatory,
        evidence_required: rule.evidence_required,
        effective_from: rule.effective_from,
      })),
    );
  }

  /**
   * Activation gate: a specification may only go live when every mandatory
   * regulation is satisfied, every distribution test passed and each release
   * market has an approved artwork revision.
   */
  private async assertActivatable(org: string, spec: PackagingSpec): Promise<void> {
    if (spec.status !== 'approved') {
      throw new BadRequestException(
        `Only an approved specification can be activated (current status: ${spec.status})`,
      );
    }
    const compliance = await this.evaluateSpec(org, spec);
    if (hasBlockingViolation(compliance)) {
      const first = compliance.violations.find((violation) => violation.mandatory);
      throw new ConflictException(
        `Unresolved mandatory regulation ${first?.regulation ?? 'violation'}: ${
          first?.message ?? ''
        }`.trim(),
      );
    }
    const [failedTests, totalTests, approvals] = await Promise.all([
      this.tests.count({
        where: { organization_id: org, spec_id: spec.id, result: 'fail' as PackagingTestResult },
      }),
      this.tests.count({ where: { organization_id: org, spec_id: spec.id } }),
      this.approvals.find({
        where: {
          organization_id: org,
          spec_id: spec.id,
          decision: 'approved' as ApprovalDecision,
        },
        take: MAX_ROWS,
      }),
    ]);
    if (totalTests === 0) {
      throw new ConflictException(
        'Distribution tests must be recorded before a specification is activated',
      );
    }
    if (failedTests > 0) {
      throw new ConflictException(
        `${failedTests} failed distribution test(s) block activation of ${spec.spec_code}`,
      );
    }
    const approvedMarkets = new Set(
      approvals
        .map((approval) => String(approval.market).trim().toLowerCase())
        .filter((market) => market.length > 0),
    );
    const markets = (Array.isArray(spec.markets) ? spec.markets : [])
      .map((market) => String(market).trim())
      .filter((market) => market.length > 0);
    const missing = markets.filter((market) => !approvedMarkets.has(market.toLowerCase()));
    if (missing.length > 0) {
      throw new ConflictException(
        `Artwork approval is outstanding for market(s): ${missing.join(', ')}`,
      );
    }
  }

  /** Engineering metrics for one specification, all derived from stored data. */
  private async specMetrics(org: string, spec: PackagingSpec) {
    const children = await this.specs.find({
      where: { organization_id: org, parent_spec_id: spec.id },
      order: { created_at: 'ASC' },
      take: MAX_ROWS,
    });
    const unitVolume = volumeMm3(
      Number(spec.length_mm),
      Number(spec.width_mm),
      Number(spec.height_mm),
    );
    const contentsVolume = children.reduce(
      (sum, child) =>
        sum +
        volumeMm3(Number(child.length_mm), Number(child.width_mm), Number(child.height_mm)) *
          Math.max(1, Math.trunc(Number(child.units_per_case) || 1)),
      0,
    );
    const primary = children[0] ?? null;
    const load =
      primary && Number(spec.height_mm) > 0
        ? unitLoadEfficiency({
            pallet_length_mm: Number(spec.length_mm),
            pallet_width_mm: Number(spec.width_mm),
            pallet_height_mm: 0,
            case_length_mm: Number(primary.length_mm),
            case_width_mm: Number(primary.width_mm),
            case_height_mm: Number(primary.height_mm),
            max_stack_height_mm: Number(spec.height_mm),
            case_weight_g: Number(primary.net_weight_g),
            max_pallet_weight_g: Number(spec.gross_weight_g),
          })
        : null;
    const materials = await this.materialsFor(org, spec);
    const recyclability = specRecyclabilityScore(
      materials.map((material) => ({
        category: material.category,
        recycled_content_pct: Number(material.recycled_content_pct),
        recyclable: material.recyclable,
      })),
    );
    const factors = materials
      .map((material) => Number(material.emission_factor_kg_co2e_per_kg))
      .filter((factor) => factor > 0);
    const averageFactor =
      factors.length > 0
        ? factors.reduce((sum, factor) => sum + factor, 0) / factors.length
        : 0;
    const fees = materials
      .map((material) => Number(material.disposal_fee_per_tonne))
      .filter((fee) => fee > 0);
    const averageFee =
      fees.length > 0 ? fees.reduce((sum, fee) => sum + fee, 0) / fees.length : 0;
    const grossWeight = Number(spec.gross_weight_g);
    return {
      unit_volume_mm3: unitVolume,
      contents_volume_mm3: round2(contentsVolume),
      cube_utilization_pct:
        unitVolume > 0 ? round2((contentsVolume / unitVolume) * 100) : 0,
      void_fill_pct:
        unitVolume > 0 ? voidFillPct(contentsVolume, unitVolume) : 0,
      child_spec_count: children.length,
      unit_load: load,
      pallet_pattern: load
        ? palletPatternFit(
            Number(spec.length_mm),
            Number(spec.width_mm),
            Number(primary?.length_mm ?? 0),
            Number(primary?.width_mm ?? 0),
          )
        : null,
      recyclability_score: recyclability,
      material_recyclability: materials.map((material) => ({
        material_code: material.material_code,
        category: material.category,
        score: recyclabilityScore({
          category: material.category,
          recycled_content_pct: Number(material.recycled_content_pct),
          recyclable: material.recyclable,
        }).score,
      })),
      gwp_per_unit_kg: epdGwpPerUnit(grossWeight, averageFactor),
      epr_fee_per_unit: eprFeeAnnual(annualTonnage(1, grossWeight), averageFee),
    };
  }

  // ---------------------------------------------------------------- summary

  async summary(organizationId: string) {
    const statusRows = await this.specs
      .createQueryBuilder('s')
      .select('s.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('s.organization_id = :organizationId', { organizationId })
      .groupBy('s.status')
      .getRawMany<{ status: PackagingSpecStatus; count: string }>();
    const specsByStatus: Record<string, number> = {};
    for (const status of PACKAGING_SPEC_STATUSES) specsByStatus[status] = 0;
    for (const row of statusRows) specsByStatus[row.status] = Number(row.count) || 0;

    const mandatoryByRegulation = await this.rules
      .createQueryBuilder('r')
      .select('r.regulation', 'regulation')
      .addSelect('COUNT(*)', 'count')
      .where('r.organization_id = :organizationId', { organizationId })
      .andWhere('r.status = :status', { status: 'active' })
      .andWhere('r.mandatory = :mandatory', { mandatory: true })
      .groupBy('r.regulation')
      .getRawMany<{ regulation: Regulation; count: string }>()
      .then((rows) => {
        const counts: Record<string, number> = {};
        for (const row of rows) counts[row.regulation] = Number(row.count) || 0;
        return counts;
      });

    const specs = await this.specs.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
    const violationsByRegulation: Record<string, number> = {};
    let blockingViolations = 0;
    let compliantSpecs = 0;
    for (const spec of specs) {
      const result = await this.evaluateSpec(organizationId, spec);
      for (const violation of result.violations) {
        violationsByRegulation[violation.regulation] =
          (violationsByRegulation[violation.regulation] ?? 0) + 1;
      }
      blockingViolations += result.blocking_count;
      if (result.compliant) compliantSpecs += 1;
    }

    const [
      totalTests,
      pendingApprovals,
      rejectedApprovals,
      changeRows,
      materials,
    ] = await Promise.all([
      this.tests.count({ where: { organization_id: organizationId } }),
      this.approvals.count({
        where: {
          organization_id: organizationId,
          decision: 'pending' as ApprovalDecision,
        },
      }),
      this.approvals.count({
        where: {
          organization_id: organizationId,
          decision: 'rejected' as ApprovalDecision,
        },
      }),
      this.changes
        .createQueryBuilder('c')
        .select('c.approval_state', 'state')
        .addSelect('COALESCE(SUM(c.cost_delta), 0)', 'cost')
        .addSelect('COALESCE(SUM(c.weight_delta), 0)', 'weight')
        .addSelect('COALESCE(SUM(c.recyclability_delta), 0)', 'recyclability')
        .addSelect('COUNT(*)', 'count')
        .where('c.organization_id = :organizationId', { organizationId })
        .groupBy('c.approval_state')
        .getRawMany<{
          state: ChangeState;
          cost: string;
          weight: string;
          recyclability: string;
          count: string;
        }>(),
      this.materials.find({
        where: { organization_id: organizationId },
        take: MAX_ROWS,
      }),
    ]);

    const testOutcomes = await this.tests
      .createQueryBuilder('t')
      .select('t.result', 'result')
      .addSelect('COUNT(*)', 'count')
      .where('t.organization_id = :organizationId', { organizationId })
      .groupBy('t.result')
      .getRawMany<{ result: PackagingTestResult; count: string }>();
    const outcomes = { pass: 0, fail: 0, conditional: 0 };
    for (const row of testOutcomes) {
      const count = Number(row.count) || 0;
      if (row.result === 'pass') outcomes.pass = count;
      else if (row.result === 'fail') outcomes.fail = count;
      else if (row.result === 'conditional') outcomes.conditional = count;
    }
    const rate = testPassRate([
      ...Array.from({ length: outcomes.pass }, () => ({ result: 'pass' })),
      ...Array.from({ length: outcomes.fail }, () => ({ result: 'fail' })),
      ...Array.from({ length: outcomes.conditional }, () => ({ result: 'conditional' })),
    ]);

    let realizedCostDelta = 0;
    let realizedWeightDelta = 0;
    let realizedRecyclabilityDelta = 0;
    let realizedChangeCount = 0;
    let pendingChangeCount = 0;
    for (const row of changeRows) {
      if (row.state === 'activated') {
        realizedCostDelta += Number(row.cost) || 0;
        realizedWeightDelta += Number(row.weight) || 0;
        realizedRecyclabilityDelta += Number(row.recyclability) || 0;
        realizedChangeCount += Number(row.count) || 0;
      } else if (row.state !== 'rolled_back') {
        pendingChangeCount += Number(row.count) || 0;
      }
    }

    const bands: Record<string, number> = { low: 0, medium: 0, high: 0 };
    let recyclabilityTotal = 0;
    for (const material of materials) {
      const score = recyclabilityScore({
        category: material.category,
        recycled_content_pct: Number(material.recycled_content_pct),
        recyclable: material.recyclable,
      }).score;
      recyclabilityTotal += score;
      if (score < 40) bands.low += 1;
      else if (score < 70) bands.medium += 1;
      else bands.high += 1;
    }

    return {
      spec_status_counts: specsByStatus,
      spec_count: specs.length,
      compliant_specs: compliantSpecs,
      violation_counts_by_regulation: violationsByRegulation,
      total_violations: Object.values(violationsByRegulation).reduce(
        (sum, count) => sum + count,
        0,
      ),
      blocking_violations: blockingViolations,
      mandatory_rule_counts_by_regulation: mandatoryByRegulation,
      material_count: materials.length,
      average_recyclability_score:
        materials.length === 0 ? 0 : round2(recyclabilityTotal / materials.length),
      recyclability_distribution: bands,
      tests: {
        total: totalTests,
        passed: outcomes.pass,
        failed: outcomes.fail,
        conditional: outcomes.conditional,
        pass_rate: rate.pass_rate,
      },
      artwork_approvals: {
        pending: pendingApprovals,
        rejected: rejectedApprovals,
      },
      savings: {
        realized_changes: realizedChangeCount,
        pending_changes: pendingChangeCount,
        cost_delta: round2(realizedCostDelta),
        weight_delta_g: round2(realizedWeightDelta),
        recyclability_delta: round2(realizedRecyclabilityDelta),
      },
    };
  }

  // ------------------------------------------------------------ specifications

  listSpecs(
    org: string,
    filters: {
      status?: PackagingSpecStatus;
      level?: PackagingLevel;
      productId?: string;
      productCategory?: string;
      parentId?: string;
    } = {},
  ) {
    const query = this.specs
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('s.status = :status', { status: filters.status });
    if (filters.level) query.andWhere('s.level = :level', { level: filters.level });
    if (filters.productId) {
      query.andWhere('s.product_id = :productId', { productId: filters.productId });
    }
    if (filters.productCategory) {
      query.andWhere('s.product_category = :productCategory', {
        productCategory: filters.productCategory,
      });
    }
    if (filters.parentId) {
      query.andWhere('s.parent_spec_id = :parentId', { parentId: filters.parentId });
    }
    return query
      .orderBy('s.created_at', 'DESC')
      .addOrderBy('s.spec_code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  getSpec(org: string, id: string) {
    return this.specOrFail(org, id);
  }

  async createSpec(actor: PackagingComplianceActor, body: LooseBody) {
    requireFields(body, ['product_name', 'level']);
    const level = requireEnum(body.level, 'level', PACKAGING_LEVELS) as PackagingLevel;
    const parentSpecId =
      body.parent_spec_id === undefined || body.parent_spec_id === null || body.parent_spec_id === ''
        ? null
        : (await this.specOrFail(actor.organization_id, body.parent_spec_id)).id;
    const materialIds =
      body.material_ids === undefined ? [] : this.optionalUuidList(body.material_ids, 'material_ids');
    for (const materialId of materialIds) {
      await this.materialOrFail(actor.organization_id, materialId);
    }
    const markets = this.toStringList(body.markets, 'markets', 20);
    const evidenceCodes = this.toStringList(body.evidence_codes, 'evidence_codes', 40);
    const productId =
      body.product_id === undefined || body.product_id === null || body.product_id === ''
        ? null
        : body.product_id;
    optionalUuid(productId, 'product_id');
    const foodContact = requireBoolean(body.food_contact ?? false, false);
    const childResistant = requireBoolean(body.child_resistant ?? false, false);
    const unitsPerCase = requireNumber(body.units_per_case, 'units_per_case', {
      min: 0,
      max: 100000,
    });
    const casesPerPallet = requireNumber(body.cases_per_pallet, 'cases_per_pallet', {
      min: 0,
      max: 100000,
    });
    const recycledTarget = requireNumber(
      body.recycled_content_target_pct,
      'recycled_content_target_pct',
      { min: 0, max: 100 },
    );
    const specCode = await this.nextNumber(this.specs, actor.organization_id, 'spec_code', 'PKG');
    const row = await this.specs.save(
      this.specs.create({
        organization_id: actor.organization_id,
        spec_code: specCode,
        parent_spec_id: parentSpecId,
        product_id: productId,
        product_name: requireString(body.product_name, 'product_name', {
          required: true,
          max: 200,
        })!,
        product_category: requireString(body.product_category, 'product_category', {
          max: 120,
        }) ?? '',
        sku: requireString(body.sku, 'sku', { max: 120 }) ?? '',
        level,
        material_ids: materialIds,
        markets,
        evidence_codes: evidenceCodes,
        length_mm: requireNumber(body.length_mm, 'length_mm', { min: 0 }) ?? 0,
        width_mm: requireNumber(body.width_mm, 'width_mm', { min: 0 }) ?? 0,
        height_mm: requireNumber(body.height_mm, 'height_mm', { min: 0 }) ?? 0,
        net_weight_g: requireNumber(body.net_weight_g, 'net_weight_g', { min: 0 }) ?? 0,
        gross_weight_g: requireNumber(body.gross_weight_g, 'gross_weight_g', { min: 0 }) ?? 0,
        cost_per_unit:
          requireNumber(body.cost_per_unit, 'cost_per_unit', { min: 0 }) ?? 0,
        currency: this.currencyOf(body.currency),
        units_per_case: Math.trunc(unitsPerCase ?? 0),
        cases_per_pallet: Math.trunc(casesPerPallet ?? 0),
        food_contact: foodContact,
        child_resistant: childResistant,
        recycled_content_target_pct: recycledTarget ?? 0,
        status: 'draft' as PackagingSpecStatus,
        version: 1,
        notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.spec.create', 'packaging_spec', row.id, {
      spec_code: specCode,
      level,
    });
    await this.emit(actor.organization_id, 'packaging.spec.created', {
      id: row.id,
      spec_code: specCode,
      level,
    });
    return row;
  }

  async updateSpec(actor: PackagingComplianceActor, id: string, body: LooseBody) {
    const row = await this.specOrFail(actor.organization_id, id);
    if (row.status === 'active' || row.status === 'obsolete') {
      throw new BadRequestException(
        `A ${row.status} specification cannot be edited; raise a change request instead`,
      );
    }
    const whitelist = [
      'product_name',
      'product_category',
      'sku',
      'level',
      'length_mm',
      'width_mm',
      'height_mm',
      'net_weight_g',
      'gross_weight_g',
      'cost_per_unit',
      'currency',
      'units_per_case',
      'cases_per_pallet',
      'food_contact',
      'child_resistant',
      'recycled_content_target_pct',
      'parent_spec_id',
      'effective_date',
      'notes',
    ] as const;
    const patch = pickDefined<PackagingSpec>(body, whitelist);
    if (patch.level !== undefined) {
      patch.level = requireEnum(patch.level, 'level', PACKAGING_LEVELS) as PackagingLevel;
    }
    if (patch.parent_spec_id !== undefined && patch.parent_spec_id !== null) {
      if (patch.parent_spec_id === row.id) {
        throw new BadRequestException('A specification cannot be its own parent');
      }
      optionalUuid(patch.parent_spec_id, 'parent_spec_id');
      await this.specOrFail(actor.organization_id, patch.parent_spec_id);
    }
    for (const key of ['length_mm', 'width_mm', 'height_mm', 'net_weight_g', 'gross_weight_g'] as const) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = requireNumber((patch as any)[key], key, { min: 0 });
      }
    }
    for (const key of ['cost_per_unit'] as const) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = requireNumber((patch as any)[key], key, { min: 0 });
      }
    }
    for (const key of ['units_per_case', 'cases_per_pallet'] as const) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = Math.trunc(
          requireNumber((patch as any)[key], key, { min: 0, max: 100000 })!,
        );
      }
    }
    if (patch.recycled_content_target_pct !== undefined) {
      patch.recycled_content_target_pct = requireNumber(
        patch.recycled_content_target_pct,
        'recycled_content_target_pct',
        { min: 0, max: 100 },
      );
    }
    if (patch.currency !== undefined) patch.currency = this.currencyOf(patch.currency);
    if (patch.food_contact !== undefined) {
      patch.food_contact = requireBoolean(patch.food_contact, false);
    }
    if (patch.child_resistant !== undefined) {
      patch.child_resistant = requireBoolean(patch.child_resistant, false);
    }
    if (patch.effective_date !== undefined && patch.effective_date !== null) {
      patch.effective_date = this.requireDateString(patch.effective_date, 'effective_date');
    }
    if (body.material_ids !== undefined) {
      const materialIds = this.optionalUuidList(body.material_ids, 'material_ids');
      for (const materialId of materialIds) {
        await this.materialOrFail(actor.organization_id, materialId);
      }
      row.material_ids = materialIds;
    }
    if (body.markets !== undefined) row.markets = this.toStringList(body.markets, 'markets', 20);
    if (body.evidence_codes !== undefined) {
      row.evidence_codes = this.toStringList(body.evidence_codes, 'evidence_codes', 40);
    }
    Object.assign(row, patch);
    const saved = await this.specs.save(row);
    await this.log(actor, 'packaging.spec.update', 'packaging_spec', saved.id, {
      spec_code: saved.spec_code,
    });
    await this.emit(actor.organization_id, 'packaging.spec.updated', { id: saved.id });
    return saved;
  }

  /** Explicit specification workflow transition: draft → review → approved. */
  async transitionSpec(
    actor: PackagingComplianceActor,
    id: string,
    status: PackagingSpecStatus,
  ) {
    const row = await this.specOrFail(actor.organization_id, id);
    const next = requireEnum(status, 'status', PACKAGING_SPEC_STATUSES) as PackagingSpecStatus;
    if (!SPEC_TRANSITIONS[row.status].includes(next) && next !== row.status) {
      throw new BadRequestException(
        `Cannot move specification from ${row.status} to ${next}`,
      );
    }
    if (next === 'active') {
      await this.assertActivatable(actor.organization_id, row);
    }
    if (next === 'approved' && next !== row.status) {
      const compliance = await this.evaluateSpec(actor.organization_id, row);
      if (hasBlockingViolation(compliance)) {
        throw new ConflictException(
          'Resolve mandatory regulation violations before approving the specification',
        );
      }
    }
    const previousStatus = row.status;
    row.status = next;
    if (next === 'active' && !row.effective_date) row.effective_date = this.today();
    const saved = await this.specs.save(row);
    await this.log(actor, 'packaging.spec.status', 'packaging_spec', saved.id, {
      from: previousStatus,
      status: next,
    });
    await this.emit(actor.organization_id, 'packaging.spec.status_changed', {
      id: saved.id,
      status: next,
    });
    return saved;
  }

  async activateSpec(actor: PackagingComplianceActor, id: string) {
    const row = await this.specOrFail(actor.organization_id, id);
    if (row.status === 'active') return row;
    if (row.status !== 'approved') {
      throw new BadRequestException(
        `Only an approved specification can be activated (current status: ${row.status})`,
      );
    }
    await this.assertActivatable(actor.organization_id, row);
    row.status = 'active';
    row.effective_date = this.today();
    const saved = await this.specs.save(row);
    await this.log(actor, 'packaging.spec.activate', 'packaging_spec', saved.id, {
      spec_code: saved.spec_code,
    });
    await this.emit(actor.organization_id, 'packaging.spec.activated', {
      id: saved.id,
      spec_code: saved.spec_code,
    });
    return saved;
  }

  async obsoleteSpec(actor: PackagingComplianceActor, id: string, body: LooseBody = {}) {
    const row = await this.specOrFail(actor.organization_id, id);
    if (row.status === 'obsolete') return row;
    if (!SPEC_TRANSITIONS[row.status].includes('obsolete')) {
      throw new BadRequestException(`Cannot obsolete a ${row.status} specification`);
    }
    row.status = 'obsolete';
    row.notes = [row.notes, requireString(body.reason, 'reason', { max: 500 }) ?? '']
      .filter((entry) => entry.length > 0)
      .join(' | ');
    const saved = await this.specs.save(row);
    await this.log(actor, 'packaging.spec.obsolete', 'packaging_spec', saved.id);
    await this.emit(actor.organization_id, 'packaging.spec.obsoleted', { id: saved.id });
    return saved;
  }

  /** Full compliance report for one specification. */
  async specCompliance(org: string, id: string) {
    const row = await this.specOrFail(org, id);
    const compliance = await this.evaluateSpec(org, row);
    const [failedTests, totalTests, approvals] = await Promise.all([
      this.tests.count({
        where: { organization_id: org, spec_id: row.id, result: 'fail' as PackagingTestResult },
      }),
      this.tests.count({ where: { organization_id: org, spec_id: row.id } }),
      this.approvals.find({
        where: { organization_id: org, spec_id: row.id },
        take: MAX_ROWS,
      }),
    ]);
    const approvedMarkets = approvals
      .filter((approval) => approval.decision === 'approved')
      .map((approval) => approval.market)
      .filter((market) => market.length > 0);
    const missingApprovals = (Array.isArray(row.markets) ? row.markets : []).filter(
      (market) => !approvedMarkets.includes(market),
    );
    return {
      spec: row,
      compliance,
      highest_severity: highestSeverity(compliance.violations),
      tests: {
        total: totalTests,
        failed: failedTests,
      },
      activation_blocked:
        hasBlockingViolation(compliance) || failedTests > 0 || missingApprovals.length > 0,
      missing_artwork_markets: missingApprovals,
    };
  }

  /** Engineering metrics for one specification. */
  async specScorecard(org: string, id: string) {
    const row = await this.specOrFail(org, id);
    const metrics = await this.specMetrics(org, row);
    const compliance = await this.evaluateSpec(org, row);
    const tests = await this.tests.find({
      where: { organization_id: org, spec_id: row.id },
      order: { test_date: 'DESC' },
      take: MAX_ROWS,
    });
    const rate = testPassRate(tests.map((test) => ({ result: test.result })));
    return {
      spec_id: row.id,
      spec_code: row.spec_code,
      status: row.status,
      level: row.level,
      metrics,
      compliance_summary: {
        violation_count: compliance.violation_count,
        blocking_count: compliance.blocking_count,
        compliant: compliance.compliant,
      },
      test_pass_rate: rate,
      ist_volume_score: round2(
        istaVolumeScore({
          pass_rate_pct: rate.pass_rate,
          cube_utilization_pct: metrics.cube_utilization_pct,
          unit_load_efficiency_pct: metrics.unit_load?.efficiency_pct ?? 0,
          has_failed_test: rate.failed > 0,
        }),
      ),
    };
  }

  // ---------------------------------------------------------------- materials

  listMaterials(
    org: string,
    filters: { category?: MaterialCategory; recyclable?: boolean; supplier?: string } = {},
  ) {
    const query = this.materials
      .createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId: org });
    if (filters.category) {
      query.andWhere('m.category = :category', { category: filters.category });
    }
    if (filters.recyclable !== undefined) {
      query.andWhere('m.recyclable = :recyclable', { recyclable: filters.recyclable });
    }
    if (filters.supplier) {
      query.andWhere('m.supplier = :supplier', { supplier: filters.supplier });
    }
    return query
      .orderBy('m.created_at', 'DESC')
      .addOrderBy('m.material_code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  getMaterial(org: string, id: string) {
    return this.materialOrFail(org, id);
  }

  async createMaterial(actor: PackagingComplianceActor, body: LooseBody) {
    requireFields(body, ['material_code', 'name', 'category']);
    const code = requireString(body.material_code, 'material_code', {
      required: true,
      max: 60,
    })!;
    const duplicate = await this.materials.findOne({
      where: { organization_id: actor.organization_id, material_code: code },
    });
    if (duplicate) throw new ConflictException('Material code already exists');
    const row = await this.materials.save(
      this.materials.create({
        organization_id: actor.organization_id,
        material_code: code,
        name: requireString(body.name, 'name', { required: true, max: 200 })!,
        category: requireEnum(body.category, 'category', MATERIAL_CATEGORIES) as MaterialCategory,
        recycled_content_pct:
          requireNumber(body.recycled_content_pct, 'recycled_content_pct', {
            min: 0,
            max: 100,
          }) ?? 0,
        recyclable: requireBoolean(body.recyclable ?? false, false),
        food_contact_grade: requireBoolean(body.food_contact_grade ?? false, false),
        density_g_cm3:
          requireNumber(body.density_g_cm3, 'density_g_cm3', { min: 0 }) ?? 0,
        emission_factor_kg_co2e_per_kg:
          requireNumber(body.emission_factor_kg_co2e_per_kg, 'emission_factor_kg_co2e_per_kg', {
            min: 0,
          }) ?? 0,
        disposal_epr_category: body.disposal_epr_category
          ? (requireEnum(
              body.disposal_epr_category,
              'disposal_epr_category',
              DISPOSAL_EPR_CATEGORIES,
            ) as DisposalEprCategory)
          : 'none',
        disposal_fee_per_tonne:
          requireNumber(body.disposal_fee_per_tonne, 'disposal_fee_per_tonne', { min: 0 }) ?? 0,
        supplier: requireString(body.supplier, 'supplier', { max: 200 }) ?? '',
        certifications: this.toStringList(body.certifications, 'certifications', 20),
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.material.create', 'packaging_material', row.id, {
      material_code: code,
    });
    await this.emit(actor.organization_id, 'packaging.material.created', {
      id: row.id,
      material_code: code,
    });
    return row;
  }

  async updateMaterial(actor: PackagingComplianceActor, id: string, body: LooseBody) {
    const row = await this.materialOrFail(actor.organization_id, id);
    const whitelist = [
      'name',
      'category',
      'recycled_content_pct',
      'recyclable',
      'food_contact_grade',
      'density_g_cm3',
      'emission_factor_kg_co2e_per_kg',
      'disposal_epr_category',
      'disposal_fee_per_tonne',
      'supplier',
      'notes',
    ] as const;
    const patch = pickDefined<PackagingMaterial>(body, whitelist);
    if (patch.category !== undefined) {
      patch.category = requireEnum(patch.category, 'category', MATERIAL_CATEGORIES) as MaterialCategory;
    }
    if (patch.disposal_epr_category !== undefined) {
      patch.disposal_epr_category = requireEnum(
        patch.disposal_epr_category,
        'disposal_epr_category',
        DISPOSAL_EPR_CATEGORIES,
      ) as DisposalEprCategory;
    }
    if (patch.recycled_content_pct !== undefined) {
      patch.recycled_content_pct = requireNumber(
        patch.recycled_content_pct,
        'recycled_content_pct',
        { min: 0, max: 100 },
      );
    }
    for (const key of ['density_g_cm3', 'emission_factor_kg_co2e_per_kg', 'disposal_fee_per_tonne'] as const) {
      if ((patch as any)[key] !== undefined) {
        (patch as any)[key] = requireNumber((patch as any)[key], key, { min: 0 });
      }
    }
    if (patch.recyclable !== undefined) patch.recyclable = requireBoolean(patch.recyclable, false);
    if (patch.food_contact_grade !== undefined) {
      patch.food_contact_grade = requireBoolean(patch.food_contact_grade, false);
    }
    if (body.certifications !== undefined) {
      row.certifications = this.toStringList(body.certifications, 'certifications', 20);
    }
    Object.assign(row, patch);
    const saved = await this.materials.save(row);
    await this.log(actor, 'packaging.material.update', 'packaging_material', saved.id);
    await this.emit(actor.organization_id, 'packaging.material.updated', { id: saved.id });
    return saved;
  }

  // ------------------------------------------------------------------- rules

  listRules(
    org: string,
    filters: { status?: RegulationStatus; regulation?: Regulation; jurisdiction?: string } = {},
  ) {
    const query = this.rules
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('r.status = :status', { status: filters.status });
    if (filters.regulation) {
      query.andWhere('r.regulation = :regulation', { regulation: filters.regulation });
    }
    if (filters.jurisdiction) {
      query.andWhere('r.jurisdiction = :jurisdiction', {
        jurisdiction: filters.jurisdiction,
      });
    }
    return query
      .orderBy('r.created_at', 'DESC')
      .addOrderBy('r.rule_code', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  getRule(org: string, id: string) {
    return this.ruleOrFail(org, id);
  }

  async createRule(actor: PackagingComplianceActor, body: LooseBody) {
    requireFields(body, ['rule_code', 'regulation', 'jurisdiction']);
    const code = requireString(body.rule_code, 'rule_code', { required: true, max: 60 })!;
    const duplicate = await this.rules.findOne({
      where: { organization_id: actor.organization_id, rule_code: code },
    });
    if (duplicate) throw new ConflictException('Regulation rule code already exists');
    const row = await this.rules.save(
      this.rules.create({
        organization_id: actor.organization_id,
        rule_code: code,
        regulation: requireEnum(body.regulation, 'regulation', REGULATIONS) as Regulation,
        jurisdiction: requireString(body.jurisdiction, 'jurisdiction', {
          required: true,
          max: 80,
        })!,
        product_category:
          requireString(body.product_category, 'product_category', { max: 120 }) ?? WILDCARD,
        market: requireString(body.market, 'market', { max: 80 }) ?? WILDCARD,
        requirement: requireString(body.requirement, 'requirement', { max: 4000 }) ?? '',
        mandatory: requireBoolean(body.mandatory ?? false, false),
        evidence_required: requireBoolean(body.evidence_required ?? false, false),
        effective_from:
          body.effective_from === undefined ||
          body.effective_from === null ||
          body.effective_from === ''
            ? null
            : this.requireDateString(body.effective_from, 'effective_from'),
        status: 'active' as RegulationStatus,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.rule.create', 'regulation_rule', row.id, {
      rule_code: code,
      regulation: row.regulation,
    });
    await this.emit(actor.organization_id, 'packaging.rule.created', {
      id: row.id,
      rule_code: code,
    });
    return row;
  }

  async updateRule(actor: PackagingComplianceActor, id: string, body: LooseBody) {
    const row = await this.ruleOrFail(actor.organization_id, id);
    const whitelist = [
      'regulation',
      'jurisdiction',
      'product_category',
      'market',
      'requirement',
      'mandatory',
      'evidence_required',
      'effective_from',
      'status',
      'notes',
    ] as const;
    const patch = pickDefined<RegulationRule>(body, whitelist);
    if (patch.regulation !== undefined) {
      patch.regulation = requireEnum(patch.regulation, 'regulation', REGULATIONS) as Regulation;
    }
    if (patch.status !== undefined) {
      patch.status = requireEnum(patch.status, 'status', REGULATION_STATUSES) as RegulationStatus;
      if (patch.status === 'active' && row.status === 'retired') {
        throw new BadRequestException('Retired rules cannot be reactivated');
      }
    }
    if (patch.mandatory !== undefined) patch.mandatory = requireBoolean(patch.mandatory, false);
    if (patch.evidence_required !== undefined) {
      patch.evidence_required = requireBoolean(patch.evidence_required, false);
    }
    if (patch.effective_from !== undefined && patch.effective_from !== null && patch.effective_from !== '') {
      patch.effective_from = this.requireDateString(patch.effective_from, 'effective_from');
    }
    Object.assign(row, patch);
    const saved = await this.rules.save(row);
    await this.log(actor, 'packaging.rule.update', 'regulation_rule', saved.id);
    await this.emit(actor.organization_id, 'packaging.rule.updated', { id: saved.id });
    return saved;
  }

  async retireRule(actor: PackagingComplianceActor, id: string) {
    const row = await this.ruleOrFail(actor.organization_id, id);
    if (row.status === 'retired') return row;
    row.status = 'retired' as RegulationStatus;
    const saved = await this.rules.save(row);
    await this.log(actor, 'packaging.rule.retire', 'regulation_rule', saved.id);
    await this.emit(actor.organization_id, 'packaging.rule.retired', { id: saved.id });
    return saved;
  }

  // ------------------------------------------------------------------- tests

  listTests(
    org: string,
    filters: {
      specId?: string;
      result?: PackagingTestResult;
      testType?: PackagingTestType;
    } = {},
  ) {
    const query = this.tests
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId: org });
    if (filters.specId) {
      query.andWhere('t.spec_id = :specId', { specId: filters.specId });
    }
    if (filters.result) query.andWhere('t.result = :result', { result: filters.result });
    if (filters.testType) {
      query.andWhere('t.test_type = :testType', { testType: filters.testType });
    }
    return query
      .orderBy('t.test_date', 'DESC')
      .addOrderBy('t.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  getTest(org: string, id: string) {
    return this.testOrFail(org, id);
  }

  async createTest(actor: PackagingComplianceActor, body: LooseBody) {
    requireFields(body, ['spec_id', 'test_type', 'test_date']);
    requireUuid(body.spec_id, 'spec_id');
    const specId = body.spec_id as string;
    await this.specOrFail(actor.organization_id, specId);
    const retestOf =
      body.retest_of === undefined || body.retest_of === null || body.retest_of === ''
        ? null
        : (await this.testOrFail(actor.organization_id, body.retest_of)).id;
    const testDate = this.requireDateString(body.test_date, 'test_date');
    const measured = requireNumber(body.measured_value, 'measured_value', { min: 0 }) ?? 0;
    const threshold = requireNumber(body.threshold, 'threshold', { min: 0 }) ?? 0;
    const row = await this.tests.save(
      this.tests.create({
        organization_id: actor.organization_id,
        test_number: await this.nextNumber(
          this.tests,
          actor.organization_id,
          'test_number',
          'PKG',
        ),
        spec_id: specId,
        test_type: requireEnum(body.test_type, 'test_type', TEST_TYPES) as PackagingTestType,
        standard: requireString(body.standard, 'standard', { max: 120 }) ?? '',
        test_date: testDate,
        result: requireEnum(body.result, 'result', TEST_RESULTS) as PackagingTestResult,
        measured_value: measured,
        threshold,
        unit: requireString(body.unit, 'unit', { max: 20 }) ?? '',
        lab: requireString(body.lab, 'lab', { max: 200 }) ?? '',
        technician: requireString(body.technician, 'technician', { max: 200 }) ?? '',
        retest_of: retestOf,
        notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.test.create', 'packaging_test', row.id, {
      test_number: row.test_number,
      result: row.result,
    });
    await this.emit(actor.organization_id, 'packaging.test.recorded', {
      id: row.id,
      spec_id: specId,
      result: row.result,
    });
    return row;
  }

  /** Re-run a test: the new record points back at the failed parent run. */
  async retestTest(actor: PackagingComplianceActor, id: string, body: LooseBody = {}) {
    const parent = await this.testOrFail(actor.organization_id, id);
    requireFields(body, ['result']);
    if (parent.result !== 'fail' && parent.result !== 'conditional') {
      throw new BadRequestException('Only failed or conditional tests can be retested');
    }
    const testDate =
      body.test_date === undefined || body.test_date === null || body.test_date === ''
        ? this.today()
        : this.requireDateString(body.test_date, 'test_date');
    const result = requireEnum(body.result, 'result', TEST_RESULTS) as PackagingTestResult;
    const row = await this.tests.save(
      this.tests.create({
        organization_id: actor.organization_id,
        test_number: await this.nextNumber(
          this.tests,
          actor.organization_id,
          'test_number',
          'PKG',
        ),
        spec_id: parent.spec_id,
        test_type: parent.test_type,
        standard:
          requireString(body.standard, 'standard', { max: 120 }) ?? parent.standard,
        test_date: testDate,
        result,
        measured_value:
          requireNumber(body.measured_value, 'measured_value', { min: 0 }) ??
          parent.measured_value,
        threshold:
          requireNumber(body.threshold, 'threshold', { min: 0 }) ?? parent.threshold,
        unit: requireString(body.unit, 'unit', { max: 20 }) ?? parent.unit,
        lab: requireString(body.lab, 'lab', { max: 200 }) ?? parent.lab,
        technician: requireString(body.technician, 'technician', { max: 200 }) ?? parent.technician,
        retest_of: parent.id,
        notes:
          requireString(body.notes, 'notes', { max: 4000 }) ??
          `Retest of ${parent.test_number}`,
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.test.retest', 'packaging_test', row.id, {
      parent_test_id: parent.id,
      result,
    });
    await this.emit(actor.organization_id, 'packaging.test.retested', {
      id: row.id,
      spec_id: parent.spec_id,
      result,
    });
    return row;
  }

  // --------------------------------------------------------------- approvals

  listApprovals(
    org: string,
    filters: {
      specId?: string;
      market?: string;
      decision?: ApprovalDecision;
      approverRole?: ApproverRole;
    } = {},
  ) {
    const query = this.approvals
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId: org });
    if (filters.specId) {
      query.andWhere('a.spec_id = :specId', { specId: filters.specId });
    }
    if (filters.market) query.andWhere('a.market = :market', { market: filters.market });
    if (filters.decision) {
      query.andWhere('a.decision = :decision', { decision: filters.decision });
    }
    if (filters.approverRole) {
      query.andWhere('a.approver_role = :approverRole', {
        approverRole: filters.approverRole,
      });
    }
    return query
      .orderBy('a.created_at', 'DESC')
      .addOrderBy('a.market', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  getApproval(org: string, id: string) {
    return this.approvalOrFail(org, id);
  }

  async createApproval(actor: PackagingComplianceActor, body: LooseBody) {
    requireFields(body, ['spec_id', 'artwork_version', 'market', 'approver_role']);
    requireUuid(body.spec_id, 'spec_id');
    const specId = body.spec_id as string;
    await this.specOrFail(actor.organization_id, specId);
    const market = requireString(body.market, 'market', { required: true, max: 80 })!;
    const duplicate = await this.approvals.findOne({
      where: {
        organization_id: actor.organization_id,
        spec_id: specId,
        artwork_version: requireString(body.artwork_version, 'artwork_version', {
          required: true,
          max: 40,
        }),
        market,
      },
    });
    if (duplicate) {
      throw new ConflictException(
        'This artwork revision is already routed for approval in that market',
      );
    }
    const approverId =
      body.approver_id === undefined || body.approver_id === null || body.approver_id === ''
        ? null
        : body.approver_id;
    optionalUuid(approverId, 'approver_id');
    const row = await this.approvals.save(
      this.approvals.create({
        organization_id: actor.organization_id,
        approval_number: await this.nextNumber(
          this.approvals,
          actor.organization_id,
          'approval_number',
          'PKG',
        ),
        spec_id: specId,
        artwork_version: requireString(body.artwork_version, 'artwork_version', {
          required: true,
          max: 40,
        })!,
        market,
        regulations: this.toStringList(body.regulations, 'regulations', 20),
        approver_role: requireEnum(
          body.approver_role,
          'approver_role',
          APPROVER_ROLES,
        ) as ApproverRole,
        approver_id: approverId,
        approver_name: requireString(body.approver_name, 'approver_name', { max: 200 }) ?? '',
        decision: requireEnum(
          body.decision ?? 'pending',
          'decision',
          APPROVAL_DECISIONS,
        ) as ApprovalDecision,
        comments: requireString(body.comments, 'comments', { max: 4000 }) ?? '',
        effective_date:
          body.effective_date === undefined ||
          body.effective_date === null ||
          body.effective_date === ''
            ? null
            : this.requireDateString(body.effective_date, 'effective_date'),
        decided_at:
          (body.decision ?? 'pending') === 'pending' ? null : this.today(),
        notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.approval.create', 'packaging_approval', row.id, {
      approval_number: row.approval_number,
      market,
    });
    await this.emit(actor.organization_id, 'packaging.approval.routed', {
      id: row.id,
      spec_id: specId,
      market,
      decision: row.decision,
    });
    return row;
  }

  async decideApproval(actor: PackagingComplianceActor, id: string, body: LooseBody) {
    const row = await this.approvalOrFail(actor.organization_id, id);
    requireFields(body, ['decision']);
    const next = requireEnum(body.decision, 'decision', APPROVAL_DECISIONS) as ApprovalDecision;
    if (next === 'pending' || (!APPROVAL_TRANSITIONS[row.decision].includes(next) && next !== row.decision)) {
      throw new BadRequestException(
        `Cannot move artwork approval from ${row.decision} to ${next}`,
      );
    }
    row.decision = next;
    row.decided_at = this.today();
    if (body.approver_id !== undefined) {
      row.approver_id =
        body.approver_id === null || body.approver_id === '' ? null : body.approver_id;
      optionalUuid(row.approver_id, 'approver_id');
    }
    row.approver_name =
      requireString(body.approver_name, 'approver_name', { max: 200 }) ?? row.approver_name;
    row.comments = requireString(body.comments, 'comments', { max: 4000 }) ?? row.comments;
    row.effective_date =
      body.effective_date === undefined || body.effective_date === null || body.effective_date === ''
        ? row.effective_date
        : this.requireDateString(body.effective_date, 'effective_date');
    const saved = await this.approvals.save(row);
    await this.log(actor, 'packaging.approval.decision', 'packaging_approval', saved.id, {
      decision: next,
    });
    await this.emit(actor.organization_id, 'packaging.approval.decided', {
      id: saved.id,
      decision: next,
    });
    return saved;
  }

  // ----------------------------------------------------------------- changes

  listChanges(
    org: string,
    filters: {
      specId?: string;
      state?: ChangeState;
      reason?: ChangeReason;
    } = {},
  ) {
    const query = this.changes
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org });
    if (filters.specId) {
      query.andWhere('c.spec_id = :specId', { specId: filters.specId });
    }
    if (filters.state) {
      query.andWhere('c.approval_state = :state', { state: filters.state });
    }
    if (filters.reason) {
      query.andWhere('c.change_reason = :reason', { reason: filters.reason });
    }
    return query
      .orderBy('c.created_at', 'DESC')
      .addOrderBy('c.change_number', 'ASC')
      .take(MAX_ROWS)
      .getMany();
  }

  getChange(org: string, id: string) {
    return this.changeOrFail(org, id);
  }

  async createChange(actor: PackagingComplianceActor, body: LooseBody) {
    requireFields(body, ['spec_id', 'change_reason']);
    requireUuid(body.spec_id, 'spec_id');
    const specId = body.spec_id as string;
    await this.specOrFail(actor.organization_id, specId);
    const changeNumber = await this.nextNumber(
      this.changes,
      actor.organization_id,
      'change_number',
      'CHG',
    );
    const row = await this.changes.save(
      this.changes.create({
        organization_id: actor.organization_id,
        change_number: changeNumber,
        spec_id: specId,
        title: requireString(body.title, 'title', { max: 200 }) ?? '',
        change_reason: requireEnum(
          body.change_reason,
          'change_reason',
          CHANGE_REASONS,
        ) as ChangeReason,
        cost_delta: requireNumber(body.cost_delta, 'cost_delta', { min: -1000000000 }) ?? 0,
        weight_delta:
          requireNumber(body.weight_delta, 'weight_delta', { min: -100000000 }) ?? 0,
        recyclability_delta:
          requireNumber(body.recyclability_delta, 'recyclability_delta', {
            min: -100,
            max: 100,
          }) ?? 0,
        approval_state: 'draft' as ChangeState,
        effective_date:
          body.effective_date === undefined ||
          body.effective_date === null ||
          body.effective_date === ''
            ? null
            : this.requireDateString(body.effective_date, 'effective_date'),
        rollback_plan: requireString(body.rollback_plan, 'rollback_plan', { max: 4000 }) ?? '',
        notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'packaging.change.create', 'packaging_change', row.id, {
      change_number: changeNumber,
      change_reason: row.change_reason,
    });
    await this.emit(actor.organization_id, 'packaging.change.created', {
      id: row.id,
      change_number: changeNumber,
      spec_id: specId,
    });
    return row;
  }

  async updateChange(actor: PackagingComplianceActor, id: string, body: LooseBody) {
    const row = await this.changeOrFail(actor.organization_id, id);
    if (row.approval_state !== 'draft' && row.approval_state !== 'rejected') {
      throw new BadRequestException(
        `A ${row.approval_state} change request can no longer be edited`,
      );
    }
    const whitelist = [
      'title',
      'change_reason',
      'cost_delta',
      'weight_delta',
      'recyclability_delta',
      'effective_date',
      'rollback_plan',
      'notes',
    ] as const;
    const patch = pickDefined<PackagingChange>(body, whitelist);
    if (patch.change_reason !== undefined) {
      patch.change_reason = requireEnum(
        patch.change_reason,
        'change_reason',
        CHANGE_REASONS,
      ) as ChangeReason;
    }
    if (patch.cost_delta !== undefined) {
      patch.cost_delta = requireNumber(patch.cost_delta, 'cost_delta', { min: -1000000000 });
    }
    if (patch.weight_delta !== undefined) {
      patch.weight_delta = requireNumber(patch.weight_delta, 'weight_delta', {
        min: -100000000,
      });
    }
    if (patch.recyclability_delta !== undefined) {
      patch.recyclability_delta = requireNumber(
        patch.recyclability_delta,
        'recyclability_delta',
        { min: -100, max: 100 },
      );
    }
    if (patch.effective_date !== undefined && patch.effective_date !== null && patch.effective_date !== '') {
      patch.effective_date = this.requireDateString(patch.effective_date, 'effective_date');
    }
    Object.assign(row, patch);
    const saved = await this.changes.save(row);
    await this.log(actor, 'packaging.change.update', 'packaging_change', saved.id);
    await this.emit(actor.organization_id, 'packaging.change.updated', { id: saved.id });
    return saved;
  }

  /** Workflow transition that carries no side effects on the specification. */
  async transitionChange(
    actor: PackagingComplianceActor,
    id: string,
    state: ChangeState,
    body: LooseBody = {},
  ) {
    const row = await this.changeOrFail(actor.organization_id, id);
    const next = requireEnum(state, 'approval_state', CHANGE_STATES) as ChangeState;
    if (next === 'activated' || next === 'rolled_back') {
      throw new BadRequestException(
        'Use the activate or rollback endpoint for that transition',
      );
    }
    if (!CHANGE_TRANSITIONS[row.approval_state].includes(next) && next !== row.approval_state) {
      throw new BadRequestException(
        `Cannot move change from ${row.approval_state} to ${next}`,
      );
    }
    row.approval_state = next;
    if (next !== 'draft') {
      row.decided_at = this.today();
      row.decided_by_name =
        requireString(body.decided_by_name, 'decided_by_name', { max: 200 }) ??
        row.decided_by_name;
    }
    const saved = await this.changes.save(row);
    await this.log(actor, 'packaging.change.status', 'packaging_change', saved.id, {
      approval_state: next,
    });
    await this.emit(actor.organization_id, 'packaging.change.status_changed', {
      id: saved.id,
      approval_state: next,
    });
    return saved;
  }

  /**
   * Apply an approved change to its specification. The deltas are replayed
   * onto the parent spec, the specification is re-validated against every
   * applicable regulation and the version is bumped.
   */
  async activateChange(actor: PackagingComplianceActor, id: string) {
    const row = await this.changeOrFail(actor.organization_id, id);
    if (row.approval_state === 'activated') return row;
    if (!CHANGE_TRANSITIONS[row.approval_state].includes('activated')) {
      throw new BadRequestException(
        `Cannot activate a ${row.approval_state} change request`,
      );
    }
    const spec = await this.specOrFail(actor.organization_id, row.spec_id);
    const projected = this.applyDelta({ ...spec }, row);
    const compliance = await this.evaluateSpec(actor.organization_id, projected);
    if (hasBlockingViolation(compliance)) {
      const first = compliance.violations.find((violation) => violation.mandatory);
      throw new ConflictException(
        `Change would leave a mandatory regulation unresolved (${first?.regulation ?? 'unknown'}): ${
          first?.message ?? ''
        }`.trim(),
      );
    }
    const failedTests = await this.tests.count({
      where: {
        organization_id: actor.organization_id,
        spec_id: spec.id,
        result: 'fail' as PackagingTestResult,
      },
    });
    if (failedTests > 0) {
      throw new ConflictException(
        `${failedTests} failed distribution test(s) block change activation`,
      );
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      spec.cost_per_unit = projected.cost_per_unit;
      spec.net_weight_g = projected.net_weight_g;
      spec.gross_weight_g = projected.gross_weight_g;
      spec.recycled_content_target_pct = projected.recycled_content_target_pct;
      spec.version = spec.version + 1;
      await manager.save(spec);
      row.approval_state = 'activated' as ChangeState;
      row.effective_date = row.effective_date ?? this.today();
      row.decided_at = this.today();
      if (!row.decided_by_name) row.decided_by_name = 'system';
      return manager.save(row);
    });
    await this.log(actor, 'packaging.change.activate', 'packaging_change', saved.id, {
      change_number: saved.change_number,
      spec_id: spec.id,
      cost_delta: Number(saved.cost_delta),
      weight_delta: Number(saved.weight_delta),
    });
    await this.emit(actor.organization_id, 'packaging.change.activated', {
      id: saved.id,
      spec_id: spec.id,
      cost_delta: Number(saved.cost_delta),
      weight_delta: Number(saved.weight_delta),
    });
    return saved;
  }

  /** Replay the signed deltas of a change onto a copy of its specification. */
  private applyDelta(target: PackagingSpec, change: PackagingChange): PackagingSpec {
    target.cost_per_unit = round2(
      Math.max(0, this.numberOrZero(target.cost_per_unit) + Number(change.cost_delta || 0)),
    );
    target.net_weight_g = round2(
      Math.max(0, this.numberOrZero(target.net_weight_g) + Number(change.weight_delta || 0)),
    );
    target.gross_weight_g = round2(
      Math.max(0, this.numberOrZero(target.gross_weight_g) + Number(change.weight_delta || 0)),
    );
    target.recycled_content_target_pct = round2(
      Math.max(
        0,
        Math.min(
          100,
          this.numberOrZero(target.recycled_content_target_pct) +
            Number(change.recyclability_delta || 0),
        ),
      ),
    );
    return target;
  }

  /** Undo an activated change and restore the previous specification values. */
  async rollbackChange(actor: PackagingComplianceActor, id: string, body: LooseBody = {}) {
    const row = await this.changeOrFail(actor.organization_id, id);
    if (row.approval_state !== 'activated') {
      throw new BadRequestException('Only an activated change request can be rolled back');
    }
    const spec = await this.specOrFail(actor.organization_id, row.spec_id);
    const saved = await this.dataSource.transaction(async (manager) => {
      const restored = manager.getRepository(PackagingSpec).create({
        ...spec,
        cost_per_unit: round2(
          Math.max(0, this.numberOrZero(spec.cost_per_unit) - Number(row.cost_delta || 0)),
        ),
        net_weight_g: round2(
          Math.max(0, this.numberOrZero(spec.net_weight_g) - Number(row.weight_delta || 0)),
        ),
        gross_weight_g: round2(
          Math.max(0, this.numberOrZero(spec.gross_weight_g) - Number(row.weight_delta || 0)),
        ),
        recycled_content_target_pct: round2(
          Math.max(
            0,
            Math.min(
              100,
              this.numberOrZero(spec.recycled_content_target_pct) -
                Number(row.recyclability_delta || 0),
            ),
          ),
        ),
        version: spec.version + 1,
      });
      restored.id = spec.id;
      await manager.getRepository(PackagingSpec).save(restored);
      row.approval_state = 'rolled_back' as ChangeState;
      row.decided_at = this.today();
      row.notes = [row.notes, requireString(body.reason, 'reason', { max: 500 }) ?? '']
        .filter((entry) => entry.length > 0)
        .join(' | ');
      return manager.save(row);
    });
    await this.log(actor, 'packaging.change.rollback', 'packaging_change', saved.id, {
      change_number: saved.change_number,
    });
    await this.emit(actor.organization_id, 'packaging.change.rolled_back', {
      id: saved.id,
      spec_id: spec.id,
    });
    return saved;
  }

  /** Cost and weight movement implied by every change raised against a spec. */
  async changeImpact(org: string, specId: string) {
    const spec = await this.specOrFail(org, specId);
    const rows = await this.changes.find({
      where: { organization_id: org, spec_id: spec.id },
      order: { created_at: 'ASC' },
      take: MAX_ROWS,
    });
    const cost = costDelta(
      this.numberOrZero(spec.cost_per_unit) -
        rows.reduce((sum, row) => sum + Number(row.cost_delta || 0), 0),
      this.numberOrZero(spec.cost_per_unit),
    );
    const weight = {
      before_g: round2(
        this.numberOrZero(spec.net_weight_g) -
          rows.reduce((sum, row) => sum + Number(row.weight_delta || 0), 0),
      ),
      after_g: this.numberOrZero(spec.net_weight_g),
    };
    return {
      spec_id: spec.id,
      spec_code: spec.spec_code,
      currency: spec.currency,
      cost: {
        before: cost.previous,
        after: cost.next,
        delta: cost.delta,
        delta_pct: cost.delta_pct,
      },
      weight: {
        before_g: weight.before_g,
        after_g: weight.after_g,
        saving_g: round2(weight.before_g - weight.after_g),
      },
      recyclability_delta: round2(
        rows.reduce((sum, row) => sum + Number(row.recyclability_delta || 0), 0),
      ),
      change_count: rows.length,
      activated_change_count: rows.filter((row) => row.approval_state === 'activated').length,
    };
  }
}
