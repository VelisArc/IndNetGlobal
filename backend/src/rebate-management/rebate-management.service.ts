import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Between, DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { CHARGEBACK_REASON_CODES, CHARGEBACK_SOURCE_TYPES, CHARGEBACK_STATUSES, REBATE_CALC_BASIS, REBATE_CLAIM_STATUSES, REBATE_PERIOD_TYPES, REBATE_PROGRAM_STATUSES, REBATE_PROGRAM_TYPES, REBATE_SCOPES, REBATE_TIER_MODES, RebateAccrual, RebateChargeback, RebateClaim, RebateProgram, RebateTier, RebateTransaction, ChargebackReasonCode, ChargebackSourceType, ChargebackStatus, RebateCalcBasis, RebateClaimStatus, RebatePeriodType, RebateProgramStatus, RebateProgramType, RebateScope, RebateTierMode } from './entities/rebate.entity';
import { averageDays, calculateRebate, chargebackAging, chargebackOutstanding, chargebackRecoveryRate, clipWindow, dateOnly, enumeratePeriods, isIsoDate, normaliseTiers, periodKey, periodState, periodWindow, round2, straightLineForecast, tierProgress, validateTiers, TierRule } from './rebate-math.util';

const PROGRAM_TRANSITIONS: Record<RebateProgramStatus, RebateProgramStatus[]> = {
  draft: ['active', 'terminated'],
  active: ['suspended', 'expired', 'terminated'],
  suspended: ['active', 'expired', 'terminated'],
  expired: ['active', 'terminated'],
  terminated: [],
};

const CLAIM_TRANSITIONS: Record<RebateClaimStatus, RebateClaimStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['under_review', 'approved', 'partially_approved', 'rejected', 'cancelled'],
  under_review: ['approved', 'partially_approved', 'rejected', 'cancelled'],
  approved: ['settled', 'cancelled'],
  partially_approved: ['settled', 'cancelled'],
  rejected: [],
  settled: [],
  cancelled: [],
};

const CHARGEBACK_TRANSITIONS: Record<ChargebackStatus, ChargebackStatus[]> = {
  open: ['investigating', 'approved', 'rejected', 'written_off'],
  investigating: ['approved', 'rejected', 'written_off'],
  approved: ['partially_recovered', 'recovered', 'written_off'],
  partially_recovered: ['recovered', 'written_off'],
  rejected: [],
  recovered: [],
  written_off: [],
};

const ACTIVE_CLAIM_STATUSES: RebateClaimStatus[] = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'partially_approved',
];

function objectBody(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('request body must be an object');
  }
  return value as Record<string, any>;
}

function isoField(value: unknown, field: string, required: boolean): string | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw new BadRequestException(`${field} is required`);
    return null;
  }
  if (!isIsoDate(value)) throw new BadRequestException(`${field} must be a valid YYYY-MM-DD date`);
  return value as string;
}

function stringList(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new BadRequestException(`${field} must be an array`);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      throw new BadRequestException(`${field} entries must be strings`);
    }
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed.toLowerCase())) continue;
    seen.add(trimmed.toLowerCase());
    out.push(trimmed);
  }
  return out;
}

function optionalMoney(
  value: unknown,
  field: string,
  opts: { min?: number; max?: number; required?: boolean } = {},
): number | null {
  const parsed = requireNumber(value, field, {
    min: opts.min ?? 0,
    max: opts.max,
    required: opts.required,
  });
  return parsed === undefined ? null : round2(parsed);
}

function documentNumber(prefix: string): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${stamp}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function escapeCsv(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function monthKey(value: string): string {
  return String(value).slice(0, 7);
}

@Injectable()
export class RebateManagementService {
  private readonly logger = new Logger(RebateManagementService.name);

  constructor(
    @InjectRepository(RebateProgram)
    private readonly programRepo: Repository<RebateProgram>,
    @InjectRepository(RebateTier)
    private readonly tierRepo: Repository<RebateTier>,
    @InjectRepository(RebateTransaction)
    private readonly transactionRepo: Repository<RebateTransaction>,
    @InjectRepository(RebateAccrual)
    private readonly accrualRepo: Repository<RebateAccrual>,
    @InjectRepository(RebateClaim)
    private readonly claimRepo: Repository<RebateClaim>,
    @InjectRepository(RebateChargeback)
    private readonly chargebackRepo: Repository<RebateChargeback>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(orgId: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch (error) {
      this.logger.warn(`Event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async audit(
    orgId: string,
    actorId: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private async findProgram(orgId: string, id: string): Promise<RebateProgram> {
    const program = await this.programRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!program) throw new NotFoundException('Rebate programme not found');
    return program;
  }

  private async tiersFor(
    orgId: string,
    programId: string,
  ): Promise<RebateTier[]> {
    return this.tierRepo.find({
      where: { organization_id: orgId, program_id: programId },
      order: { tier_order: 'ASC' },
    });
  }

  private async findClaim(orgId: string, id: string): Promise<RebateClaim> {
    const claim = await this.claimRepo.findOne({ where: { id, organization_id: orgId } });
    if (!claim) throw new NotFoundException('Rebate claim not found');
    return claim;
  }

  private async findChargeback(orgId: string, id: string): Promise<RebateChargeback> {
    const chargeback = await this.chargebackRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!chargeback) throw new NotFoundException('Chargeback not found');
    return chargeback;
  }

  private async validateProgramShape(
    body: Record<string, any>,
    existing?: RebateProgram,
  ): Promise<{
    tiers: TierRule[];
    productIds: string[];
    categories: string[];
    startDate: string;
    endDate: string;
    capAmount: number | null;
    minimumSpend: number;
    baselineSpend: number;
    targetSpend: number;
  }> {
    const name = requireString(body.name ?? existing?.name, 'name', {
      required: true,
      min: 2,
      max: 200,
    }) as string;
    const startDate = isoField(body.start_date ?? existing?.start_date, 'start_date', true) as string;
    const endDate = isoField(body.end_date ?? existing?.end_date, 'end_date', true) as string;
    if (endDate < startDate) throw new BadRequestException('end_date cannot be before start_date');
    const tiersInput = body.tiers ?? [];
    const tierErrors = validateTiers(tiersInput);
    if (tierErrors.length) throw new BadRequestException(tierErrors.join('; '));
    if (name.length < 2) throw new BadRequestException('name is required');
    const productIds = stringList(body.product_ids ?? existing?.product_ids ?? [], 'product_ids');
    const categories = stringList(body.categories ?? existing?.categories ?? [], 'categories');
    const scope = requireEnum(
      body.scope ?? existing?.scope ?? 'all',
      'scope',
      REBATE_SCOPES,
    ) as RebateScope;
    if (scope === 'product' && productIds.length === 0) {
      throw new BadRequestException('product_ids is required for a product-scoped programme');
    }
    if (scope === 'category' && categories.length === 0) {
      throw new BadRequestException('categories is required for a category-scoped programme');
    }
    const minimumSpend = optionalMoney(body.minimum_spend ?? existing?.minimum_spend ?? 0, 'minimum_spend') ?? 0;
    const baselineSpend = optionalMoney(body.baseline_spend ?? existing?.baseline_spend ?? 0, 'baseline_spend') ?? 0;
    const targetSpend = optionalMoney(body.target_spend ?? existing?.target_spend ?? 0, 'target_spend') ?? 0;
    const capRaw = body.cap_amount !== undefined ? body.cap_amount : existing?.cap_amount;
    const capAmount =
      capRaw === null || capRaw === undefined || capRaw === ''
        ? null
        : optionalMoney(capRaw, 'cap_amount', { min: 0 });
    if (capAmount !== null && capAmount < 0) throw new BadRequestException('cap_amount cannot be negative');
    return {
      tiers: normaliseTiers(tiersInput),
      productIds,
      categories,
      startDate,
      endDate,
      capAmount,
      minimumSpend,
      baselineSpend,
      targetSpend,
    };
  }

  async getSummary(orgId: string) {
    const [programs, accruals, claims, chargebacks] = await Promise.all([
      this.programRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.accrualRepo.find({ where: { organization_id: orgId }, take: 20000 }),
      this.claimRepo.find({ where: { organization_id: orgId }, take: 5000 }),
      this.chargebackRepo.find({ where: { organization_id: orgId }, take: 5000 }),
    ]);
    const posted = accruals.filter((a) => ['posted', 'claimed', 'settled'].includes(a.status));
    const unsettled = accruals.filter((a) => a.status === 'posted');
    const openClaims = claims.filter((c) => ['submitted', 'under_review', 'approved', 'partially_approved'].includes(c.status));
    const openChargebacks = chargebacks.filter(
      (c) => !['rejected', 'recovered', 'written_off'].includes(c.status),
    );
    return {
      total_programs: programs.length,
      active_programs: programs.filter((p) => p.status === 'active').length,
      expiring_programs: programs.filter(
        (p) =>
          p.status === 'active' &&
          p.end_date >= dateOnly(new Date()) &&
          p.end_date <= dateOnly(new Date(Date.now() + 60 * 86_400_000)),
      ).length,
      total_accrued: round2(posted.reduce((acc, a) => acc + Number(a.accrued_amount || 0), 0)),
      unsettled_accrued: round2(unsettled.reduce((acc, a) => acc + Number(a.accrued_amount || 0), 0)),
      settled_accrued: round2(
        accruals.filter((a) => a.status === 'settled').reduce((acc, a) => acc + Number(a.accrued_amount || 0), 0),
      ),
      total_claims: claims.length,
      open_claims: openClaims.length,
      claimed_amount: round2(claims.reduce((acc, c) => acc + Number(c.claimed_amount || 0), 0)),
      approved_amount: round2(claims.reduce((acc, c) => acc + Number(c.approved_amount || 0), 0)),
      settled_amount: round2(claims.reduce((acc, c) => acc + Number(c.settled_amount || 0), 0)),
      chargeback_count: chargebacks.length,
      open_chargebacks: openChargebacks.length,
      chargeback_exposure: round2(
        openChargebacks.reduce(
          (acc, c) => acc + chargebackOutstanding(c.amount, c.recovered_amount),
          0,
        ),
      ),
      chargeback_recovered: round2(
        chargebacks.reduce((acc, c) => acc + Number(c.recovered_amount || 0), 0),
      ),
      chargeback_recovery_rate: chargebackRecoveryRate(
        chargebacks.reduce((acc, c) => acc + Number(c.amount || 0), 0),
        chargebacks.reduce((acc, c) => acc + Number(c.recovered_amount || 0), 0),
      ),
    };
  }

  async getDashboard(orgId: string) {
    const [summary, programs, accruals, claims, chargebacks] = await Promise.all([
      this.getSummary(orgId),
      this.programRepo.find({ where: { organization_id: orgId }, take: 1000 }),
      this.accrualRepo.find({
        where: { organization_id: orgId },
        order: { period_start: 'DESC' },
        take: 5000,
      }),
      this.claimRepo.find({ where: { organization_id: orgId }, take: 1000 }),
      this.chargebackRepo.find({ where: { organization_id: orgId }, take: 2000 }),
    ]);
    const programNames = new Map(programs.map((p) => [p.id, p]));
    const byProgram = new Map<string, { program_id: string; name: string; accrued: number; periods: number }>();
    for (const accrual of accruals) {
      if (!['posted', 'claimed', 'settled'].includes(accrual.status)) continue;
      const entry = byProgram.get(accrual.program_id) || {
        program_id: accrual.program_id,
        name: programNames.get(accrual.program_id)?.name || 'Programme',
        accrued: 0,
        periods: 0,
      };
      entry.accrued = round2(entry.accrued + Number(accrual.accrued_amount || 0));
      entry.periods += 1;
      byProgram.set(accrual.program_id, entry);
    }
    const trend = new Map<string, number>();
    for (const accrual of accruals) {
      if (!['posted', 'claimed', 'settled'].includes(accrual.status)) continue;
      const key = monthKey(accrual.period_start);
      trend.set(key, round2((trend.get(key) || 0) + Number(accrual.accrued_amount || 0)));
    }
    const chargebackAgingMap: Record<string, number> = {
      '1_30': 0,
      '31_60': 0,
      '61_90': 0,
      over_90: 0,
    };
    const reasonMap = new Map<string, { count: number; amount: number }>();
    for (const chargeback of chargebacks) {
      if (['rejected', 'recovered', 'written_off'].includes(chargeback.status)) continue;
      const aging = chargebackAging(chargeback.created_at, new Date(), chargeback.due_date);
      chargebackAgingMap[aging.bucket] = round2(
        (chargebackAgingMap[aging.bucket] || 0) +
          chargebackOutstanding(chargeback.amount, chargeback.recovered_amount),
      );
      const reason = reasonMap.get(chargeback.reason_code) || { count: 0, amount: 0 };
      reason.count += 1;
      reason.amount = round2(reason.amount + chargebackOutstanding(chargeback.amount, chargeback.recovered_amount));
      reasonMap.set(chargeback.reason_code, reason);
    }
    return {
      summary,
      top_programs: [...byProgram.values()].sort((a, b) => b.accrued - a.accrued).slice(0, 8),
      monthly_accrual_trend: [...trend.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-12)
        .map(([period, amount]) => ({ period, amount })),
      claims_awaiting_review: claims
        .filter((c) => ['submitted', 'under_review'].includes(c.status))
        .slice(0, 10)
        .map((c) => ({
          id: c.id,
          claim_number: c.claim_number,
          claimed_amount: c.claimed_amount,
          status: c.status,
          program_name: programNames.get(c.program_id)?.name || 'Programme',
        })),
      chargeback_aging: chargebackAgingMap,
      chargeback_reasons: [...reasonMap.entries()].map(([reason, value]) => ({
        reason,
        ...value,
      })),
      upcoming_program_endings: programs
        .filter((p) => p.status === 'active')
        .sort((a, b) => a.end_date.localeCompare(b.end_date))
        .slice(0, 8)
        .map((p) => ({
          id: p.id,
          name: p.name,
          supplier_name: p.supplier_name,
          end_date: p.end_date,
          days_remaining: Math.round(
            (new Date(`${p.end_date}T00:00:00Z`).getTime() - new Date(`${dateOnly(new Date())}T00:00:00Z`).getTime()) /
              86_400_000,
          ),
        })),
    };
  }

  async listPrograms(
    orgId: string,
    filters: { status?: string; supplier_id?: string; q?: string; scope?: string } = {},
  ) {
    const qb = this.programRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('p.status = :status', { status: filters.status });
    if (filters.scope) qb.andWhere('p.scope = :scope', { scope: filters.scope });
    if (filters.supplier_id) {
      qb.andWhere('p.supplier_id = :supplierId', { supplier_id: filters.supplier_id });
    }
    if (filters.q) {
      qb.andWhere(
        '(LOWER(p.name) LIKE :q OR LOWER(p.program_code) LIKE :q OR LOWER(p.supplier_name) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    const programs = await qb.orderBy('p.created_at', 'DESC').take(500).getMany();
    const tierCounts = new Map<string, number>();
    if (programs.length) {
      const tiers = await this.tierRepo.find({
        where: { organization_id: orgId, program_id: In(programs.map((p) => p.id)) },
        select: ['id', 'program_id'],
      });
      for (const tier of tiers) {
        tierCounts.set(tier.program_id, (tierCounts.get(tier.program_id) || 0) + 1);
      }
    }
    return programs.map((program) => ({
      ...program,
      tier_count: tierCounts.get(program.id) || 0,
    }));
  }

  async getProgramDetail(orgId: string, id: string) {
    const program = await this.findProgram(orgId, id);
    const [tiers, accruals, claims, transactions] = await Promise.all([
      this.tiersFor(orgId, id),
      this.accrualRepo.find({
        where: { organization_id: orgId, program_id: id },
        order: { period_start: 'DESC' },
        take: 60,
      }),
      this.claimRepo.find({
        where: { organization_id: orgId, program_id: id },
        order: { created_at: 'DESC' },
        take: 30,
      }),
      this.transactionRepo.find({
        where: { organization_id: orgId, program_id: id },
        order: { transaction_date: 'DESC' },
        take: 100,
      }),
    ]);
    return {
      ...program,
      tiers,
      accruals,
      claims,
      transactions,
      totals: {
        accrued: round2(
          accruals
            .filter((a) => ['posted', 'claimed', 'settled'].includes(a.status))
            .reduce((acc, a) => acc + Number(a.accrued_amount || 0), 0),
        ),
        eligible_transactions: transactions.filter((t) => t.status === 'eligible').length,
      },
    };
  }

  async createProgram(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['name', 'start_date', 'end_date'], 'rebate programme');
    const shape = await this.validateProgramShape(source);
    const status = (source.status ?? 'draft') as RebateProgramStatus;
    if (!['draft', 'active'].includes(status)) {
      throw new BadRequestException('A new programme must be draft or active');
    }
    let programCode = String(source.program_code || '').trim().toUpperCase();
    if (programCode) {
      if (!/^[A-Z0-9-]{3,40}$/.test(programCode)) {
        throw new BadRequestException('program_code may contain A-Z, 0-9 and dashes only');
      }
    } else {
      programCode = documentNumber('RBP');
    }
    const duplicate = await this.programRepo.findOne({
      where: { organization_id: orgId, program_code: programCode },
    });
    if (duplicate) throw new ConflictException('program_code already exists');

    const program = this.programRepo.create({
      organization_id: orgId,
      program_code: programCode,
      name: String(source.name).trim(),
      description: String(source.description || '').slice(0, 4000),
      supplier_id: source.supplier_id ? String(source.supplier_id) : null,
      supplier_name: String(source.supplier_name || '').trim().slice(0, 240),
      program_type: requireEnum(
        source.program_type ?? 'volume',
        'program_type',
        REBATE_PROGRAM_TYPES,
      ) as RebateProgramType,
      calculation_basis: requireEnum(
        source.calculation_basis ?? 'purchases',
        'calculation_basis',
        REBATE_CALC_BASIS,
      ) as RebateCalcBasis,
      tier_mode: requireEnum(source.tier_mode ?? 'cumulative', 'tier_mode', REBATE_TIER_MODES) as RebateTierMode,
      scope: (source.scope ?? 'all') as RebateScope,
      product_ids: shape.productIds,
      categories: shape.categories,
      start_date: shape.startDate,
      end_date: shape.endDate,
      period_type: requireEnum(
        source.period_type ?? 'quarterly',
        'period_type',
        REBATE_PERIOD_TYPES,
      ) as RebatePeriodType,
      currency: String(source.currency || 'INR').trim().toUpperCase().slice(0, 10),
      target_spend: shape.targetSpend,
      minimum_spend: shape.minimumSpend,
      cap_amount: shape.capAmount,
      baseline_spend: shape.baselineSpend,
      settlement_terms_days: (optionalMoney(source.settlement_terms_days ?? 30, 'settlement_terms_days', {
        min: 0,
        max: 365,
      }) ?? 30) as number,
      status,
      notes: String(source.notes || '').slice(0, 4000),
      activated_at: status === 'active' ? new Date() : null,
      created_by: user.id || null,
    });
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(RebateProgram).save(program);
      const tiers = normaliseTiers(shape.tiers).map((tier) =>
        manager.getRepository(RebateTier).create({
          organization_id: orgId,
          program_id: program.id,
          tier_order: tier.tier_order,
          threshold_from: tier.threshold_from,
          threshold_to: tier.threshold_to,
          rate_percent: tier.rate_percent,
          flat_amount: tier.flat_amount,
          description: tier.description,
        }),
      );
      await manager.getRepository(RebateTier).save(tiers);
    });
    await this.audit(orgId, user.id, 'rebate_program.created', 'rebate_program', program.id, {
      status,
      program_code: program.program_code,
    });
    if (status === 'active') {
      await this.emit(orgId, 'rebate.program.activated', {
        program_id: program.id,
        program_code: program.program_code,
      });
    }
    return this.getProgramDetail(orgId, program.id);
  }

  async updateProgram(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const program = await this.findProgram(orgId, id);
    if (program.status === 'terminated') {
      throw new ConflictException('A terminated programme cannot be edited');
    }
    const structural = ['start_date', 'end_date', 'period_type', 'tier_mode', 'scope', 'calculation_basis', 'baseline_spend'];
    if (program.status !== 'draft') {
      const attempted = structural.filter((field) => source[field] !== undefined);
      if (attempted.length) {
        throw new ConflictException(
          `Cannot change ${attempted.join(', ')} after the programme leaves draft; create an amendment instead`,
        );
      }
      if (source.tiers !== undefined) {
        throw new ConflictException('Tiers can only be replaced while the programme is draft');
      }
    }
    const tierSource =
      source.tiers === undefined ? await this.tiersFor(orgId, id) : source.tiers;
    const shape = await this.validateProgramShape({ ...source, tiers: tierSource }, program);
    const stringFields: (keyof RebateProgram)[] = [
      'name',
      'description',
      'supplier_name',
      'currency',
      'notes',
    ];
    for (const field of stringFields) {
      if (source[field] !== undefined) (program as any)[field] = String(source[field]);
    }
    if (source.supplier_id !== undefined) {
      program.supplier_id = source.supplier_id ? String(source.supplier_id) : null;
    }
    if (source.program_type !== undefined) {
      program.program_type = requireEnum(source.program_type, 'program_type', REBATE_PROGRAM_TYPES) as RebateProgramType;
    }
    if (source.calculation_basis !== undefined) {
      program.calculation_basis = requireEnum(
        source.calculation_basis,
        'calculation_basis',
        REBATE_CALC_BASIS,
      ) as RebateCalcBasis;
    }
    if (source.tier_mode !== undefined && program.status === 'draft') {
      program.tier_mode = requireEnum(source.tier_mode, 'tier_mode', REBATE_TIER_MODES) as RebateTierMode;
    }
    if (source.scope !== undefined && program.status === 'draft') program.scope = source.scope;
    if (source.product_ids !== undefined && program.status === 'draft') program.product_ids = shape.productIds;
    if (source.categories !== undefined && program.status === 'draft') program.categories = shape.categories;
    if (source.start_date !== undefined && program.status === 'draft') program.start_date = shape.startDate;
    if (source.end_date !== undefined && program.status === 'draft') program.end_date = shape.endDate;
    if (source.period_type !== undefined && program.status === 'draft') {
      program.period_type = requireEnum(source.period_type, 'period_type', REBATE_PERIOD_TYPES) as RebatePeriodType;
    }
    if (source.target_spend !== undefined) program.target_spend = shape.targetSpend;
    if (source.minimum_spend !== undefined) program.minimum_spend = shape.minimumSpend;
    if (source.cap_amount !== undefined) program.cap_amount = shape.capAmount;
    if (source.baseline_spend !== undefined && program.status === 'draft') program.baseline_spend = shape.baselineSpend;
    if (source.settlement_terms_days !== undefined) {
      program.settlement_terms_days = optionalMoney(source.settlement_terms_days, 'settlement_terms_days', {
        min: 0,
        max: 365,
        required: true,
      }) as number;
    }
    program.name = String(program.name).trim();
    if (program.name.length < 2) throw new BadRequestException('name is required');
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(RebateProgram).save(program);
      if (source.tiers !== undefined && program.status === 'draft') {
        await manager.getRepository(RebateTier).delete({ organization_id: orgId, program_id: id });
        const tiers = normaliseTiers(shape.tiers).map((tier) =>
          manager.getRepository(RebateTier).create({
            organization_id: orgId,
            program_id: id,
            tier_order: tier.tier_order,
            threshold_from: tier.threshold_from,
            threshold_to: tier.threshold_to,
            rate_percent: tier.rate_percent,
            flat_amount: tier.flat_amount,
            description: tier.description,
          }),
        );
        if (tiers.length) await manager.getRepository(RebateTier).save(tiers);
      }
    });
    await this.audit(orgId, user.id, 'rebate_program.updated', 'rebate_program', id);
    return this.getProgramDetail(orgId, id);
  }

  async setProgramStatus(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const status = requireEnum(source.status, 'status', REBATE_PROGRAM_STATUSES) as RebateProgramStatus;
    const program = await this.findProgram(orgId, id);
    if (!PROGRAM_TRANSITIONS[program.status].includes(status)) {
      throw new BadRequestException(`Cannot move programme from ${program.status} to ${status}`);
    }
    if (status === 'active') {
      const tiers = await this.tiersFor(orgId, id);
      if (!tiers.length) throw new BadRequestException('A programme needs at least one tier before activation');
      if (program.end_date < dateOnly(new Date())) {
        throw new BadRequestException('The programme end date has already passed');
      }
      program.activated_at = program.activated_at || new Date();
    }
    if (status === 'terminated') program.terminated_at = new Date();
    program.status = status;
    await this.programRepo.save(program);
    await this.audit(orgId, user.id, `rebate_program.${status}`, 'rebate_program', id);
    await this.emit(orgId, `rebate.program.${status}`, { program_id: id });
    return program;
  }

  async listTiers(orgId: string, programId: string) {
    await this.findProgram(orgId, programId);
    return this.tiersFor(orgId, programId);
  }

  async listTransactions(
    orgId: string,
    filters: { program_id?: string; status?: string; from?: string; to?: string; q?: string } = {},
  ) {
    const qb = this.transactionRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId });
    if (filters.program_id) qb.andWhere('t.program_id = :programId', { program_id: filters.program_id });
    if (filters.status) qb.andWhere('t.status = :status', { status: filters.status });
    if (filters.from) qb.andWhere('t.transaction_date >= :from', { from: filters.from });
    if (filters.to) qb.andWhere('t.transaction_date <= :to', { to: filters.to });
    if (filters.q) {
      qb.andWhere(
        '(LOWER(t.source_reference) LIKE :q OR LOWER(t.product_name) LIKE :q OR LOWER(t.category) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    return qb.orderBy('t.transaction_date', 'DESC').take(1000).getMany();
  }

  private eligibilityFor(
    program: RebateProgram,
    input: {
      product_id?: string | null;
      category?: string;
      supplier_id?: string | null;
    },
  ): { status: 'eligible' | 'excluded'; reason: string } {
    if (program.scope === 'product') {
      if (!input.product_id) return { status: 'excluded', reason: 'Product missing for product-scoped programme' };
      if (!program.product_ids.some((id) => String(id).toLowerCase() === String(input.product_id).toLowerCase())) {
        return { status: 'excluded', reason: 'Product is outside the programme scope' };
      }
    }
    if (program.scope === 'category') {
      if (!input.category) return { status: 'excluded', reason: 'Category missing for category-scoped programme' };
      if (
        !program.categories.some(
          (category) => String(category).toLowerCase() === String(input.category).toLowerCase(),
        )
      ) {
        return { status: 'excluded', reason: 'Category is outside the programme scope' };
      }
    }
    if (program.supplier_id && input.supplier_id) {
      if (String(program.supplier_id).toLowerCase() !== String(input.supplier_id).toLowerCase()) {
        return { status: 'excluded', reason: 'Transaction belongs to a different supplier' };
      }
    }
    return { status: 'eligible', reason: '' };
  }

  async recordTransactions(user: any, programId: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const program = await this.findProgram(orgId, programId);
    if (program.status !== 'active') {
      throw new BadRequestException('Transactions can only be recorded against an active programme');
    }
    if (!Array.isArray(source.transactions) || source.transactions.length === 0) {
      throw new BadRequestException('transactions must be a non-empty array');
    }
    if (source.transactions.length > 1000) {
      throw new BadRequestException('At most 1000 transactions can be recorded per request');
    }
    let created = 0;
    let skipped = 0;
    let excluded = 0;
    const excludedIds: string[] = [];
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(RebateTransaction);
      for (let index = 0; index < source.transactions.length; index += 1) {
        const raw = objectBody(source.transactions[index]);
        const label = `transactions[${index}]`;
        const transactionDate = isoField(raw.transaction_date, `${label}.transaction_date`, true) as string;
        if (transactionDate < program.start_date || transactionDate > program.end_date) {
          throw new BadRequestException(`${label}.transaction_date is outside the programme period`);
        }
        const baseAmount = optionalMoney(raw.base_amount, `${label}.base_amount`, {
          required: true,
          min: 0.01,
        }) as number;
        const sourceType = String(raw.source_type || 'manual').trim().slice(0, 30);
        const sourceReference = String(raw.source_reference || '').trim().slice(0, 160);
        const sourceIdRaw = raw.source_id ? String(raw.source_id).trim().slice(0, 120) : '';
        const sourceId = sourceIdRaw || sourceReference;
        if (!sourceId) throw new BadRequestException(`${label}.source_id or source_reference is required`);
        const productId = raw.product_id ? String(raw.product_id) : null;
        if (productId) optionalUuid(productId, `${label}.product_id`);
        const supplierId = raw.supplier_id ? String(raw.supplier_id) : null;
        if (supplierId) optionalUuid(supplierId, `${label}.supplier_id`);
        const eligibility = this.eligibilityFor(program, {
          product_id: productId,
          category: String(raw.category || ''),
          supplier_id: supplierId,
        });
        const existing = await repo.findOne({
          where: {
            organization_id: orgId,
            program_id: programId,
            source_type: sourceType,
            source_id: sourceId,
          },
        });
        if (existing) {
          if (existing.status === 'reversed') {
            skipped += 1;
            continue;
          }
          if (Number(existing.base_amount) !== baseAmount) {
            throw new ConflictException(
              `${label} was already recorded with a different amount (${existing.base_amount}); reverse it first`,
            );
          }
          skipped += 1;
          continue;
        }
        const transaction = repo.create({
          organization_id: orgId,
          program_id: programId,
          source_type: sourceType,
          source_id: sourceId,
          source_reference: sourceReference || sourceId,
          transaction_date: transactionDate,
          base_amount: baseAmount,
          quantity: optionalMoney(raw.quantity ?? 0, `${label}.quantity`, { min: 0 }) ?? 0,
          product_id: productId,
          product_name: String(raw.product_name || '').slice(0, 240),
          supplier_id: supplierId,
          category: String(raw.category || '').slice(0, 160),
          status: eligibility.status,
          exclusion_reason: eligibility.reason,
          metadata: raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : null,
          created_by: user.id || null,
        });
        await repo.save(transaction);
        if (eligibility.status === 'eligible') created += 1;
        else {
          excluded += 1;
          excludedIds.push(transaction.id);
        }
      }
    });
    await this.audit(orgId, user.id, 'rebate_transactions.recorded', 'rebate_program', programId, {
      created,
      skipped,
      excluded,
    });
    await this.emit(orgId, 'rebate.transactions.recorded', {
      programId,
      created,
      skipped,
      excluded,
    });
    return { created, skipped, excluded, excluded_transaction_ids: excludedIds };
  }

  async reverseTransaction(user: any, id: string) {
    const orgId = user.organization_id as string;
    const transaction = await this.transactionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!transaction) throw new NotFoundException('Rebate transaction not found');
    if (transaction.status === 'reversed') return transaction;
    const locked = await this.accrualRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId })
      .andWhere('a.program_id = :programId', { program_id: transaction.program_id })
      .andWhere('a.period_start <= :date', { date: transaction.transaction_date })
      .andWhere('a.period_end >= :date', { date: transaction.transaction_date })
      .andWhere('a.status IN (:...statuses)', { statuses: ['posted', 'claimed', 'settled'] })
      .getOne();
    if (locked) {
      throw new ConflictException('The period is already posted; reverse the accrual before reversing transactions');
    }
    transaction.status = 'reversed';
    transaction.exclusion_reason = String(transaction.exclusion_reason || 'Reversed by user');
    await this.transactionRepo.save(transaction);
    await this.audit(orgId, user.id, 'rebate_transaction.reversed', 'rebate_transaction', id);
    return transaction;
  }

  async importPurchaseOrders(user: any, programId: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const program = await this.findProgram(orgId, programId);
    if (program.status !== 'active') {
      throw new BadRequestException('Purchase orders can only be imported into an active programme');
    }
    if (program.scope === 'product' || program.scope === 'category') {
      throw new BadRequestException(
        'Purchase-order import needs line-level allocation; use manual transactions for product or category scope',
      );
    }
    const from = isoField(source.from_date ?? program.start_date, 'from_date', true) as string;
    const to = isoField(source.to_date ?? program.end_date, 'to_date', true) as string;
    if (to < from) throw new BadRequestException('to_date cannot be before from_date');
    const qb = this.dataSource
      .getRepository(PurchaseOrder)
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId })
      .andWhere('po.created_at >= :from', { from: `${from} 00:00:00` })
      .andWhere('po.created_at <= :to', { to: `${to} 23:59:59` })
      .andWhere('po.status NOT IN (:...excluded)', {
        excluded: ['draft', 'cancelled', 'rejected'],
      });
    if (program.supplier_id) {
      qb.andWhere('LOWER(po.supplier_id) = :supplierId', {
        supplier_id: String(program.supplier_id).toLowerCase(),
      });
    } else if (program.supplier_name) {
      qb.andWhere('LOWER(po.supplier_name) = :supplierName', {
        supplier_name: program.supplier_name.toLowerCase(),
      });
    }
    const orders = await qb.orderBy('po.created_at', 'ASC').take(1000).getMany();
    if (!orders.length) return { created: 0, skipped: 0, excluded: 0, purchase_orders_scanned: 0 };
    const result = await this.recordTransactions(user, programId, {
      transactions: orders.map((po) => ({
        source_type: 'purchase_order',
        source_id: po.id,
        source_reference: po.po_number,
        transaction_date: dateOnly(po.created_at),
        base_amount: Number(po.total_amount) || 0,
        supplier_id: po.supplier_id || null,
        metadata: { program_import: true },
      })),
    });
    return { ...result, purchase_orders_scanned: orders.length };
  }

  private async calculateAccrualForWindow(
    orgId: string,
    program: RebateProgram,
    tiers: RebateTier[],
    window: { start: string; end: string },
    actorId?: string,
  ): Promise<RebateAccrual> {
    const periodKeyValue = periodKey(window.start, program.period_type);
    const transactions = await this.transactionRepo.find({
      where: {
        organization_id: orgId,
        program_id: program.id,
        status: 'eligible',
        transaction_date: Between(window.start, window.end),
      },
    });
    const eligibleSpend = round2(
      transactions.reduce((acc, transaction) => acc + Number(transaction.base_amount || 0), 0),
    );
    const calculation = calculateRebate({
      eligibleSpend,
      tiers: tiers.map((tier) => ({
        id: tier.id,
        tier_order: tier.tier_order,
        threshold_from: Number(tier.threshold_from),
        threshold_to: tier.threshold_to === null ? null : Number(tier.threshold_to),
        rate_percent: Number(tier.rate_percent),
        flat_amount: Number(tier.flat_amount),
        description: tier.description,
      })),
      mode: program.tier_mode,
      minimum_spend: Number(program.minimum_spend),
      cap_amount: program.cap_amount === null ? null : Number(program.cap_amount),
      baseline_spend: Number(program.baseline_spend),
    });
    let accrual = await this.accrualRepo.findOne({
      where: { organization_id: orgId, program_id: program.id, period_key: periodKeyValue },
    });
    if (accrual && ['posted', 'claimed', 'settled', 'reversed'].includes(accrual.status)) {
      throw new ConflictException(
        `Accrual ${periodKeyValue} is ${accrual.status} and cannot be recalculated`,
      );
    }
    if (!accrual) {
      accrual = this.accrualRepo.create({
        organization_id: orgId,
        program_id: program.id,
        period_key: periodKeyValue,
        period_start: window.start,
        period_end: window.end,
        status: 'draft',
      });
    }
    accrual.period_start = window.start;
    accrual.period_end = window.end;
    accrual.eligible_spend = eligibleSpend;
    accrual.transaction_count = transactions.length;
    accrual.tier_id = calculation.tier_id;
    accrual.tier_rate = calculation.tier_rate;
    accrual.tier_mode = program.tier_mode;
    accrual.gross_amount = calculation.gross_amount;
    accrual.accrued_amount = round2(calculation.earned_amount + Number(accrual.adjustment_amount || 0));
    accrual.cap_applied = calculation.cap_applied;
    accrual.calculation = calculation;
    accrual.calculated_at = new Date();
    await this.accrualRepo.save(accrual);
    await this.audit(orgId, actorId, 'rebate_accrual.calculated', 'rebate_accrual', accrual.id, {
      period_key: periodKeyValue,
      eligible_spend: eligibleSpend,
      accrued_amount: accrual.accrued_amount,
    });
    return accrual;
  }

  async calculateAccrual(user: any, programId: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const program = await this.findProgram(orgId, programId);
    const tiers = await this.tiersFor(orgId, programId);
    if (!tiers.length) throw new BadRequestException('The programme has no tiers');
    let window: { start: string; end: string } | null = null;
    if (source.period_key) {
      const periodKeyValue = String(source.period_key).trim();
      const raw = periodWindow(periodKeyValue, program.period_type);
      if (!raw) throw new BadRequestException('period_key does not match the programme period type');
      window = clipWindow(raw, program.start_date, program.end_date);
    } else if (source.period_start || source.period_end) {
      const start = isoField(source.period_start, 'period_start', true) as string;
      const end = isoField(source.period_end, 'period_end', true) as string;
      if (end < start) throw new BadRequestException('period_end cannot be before period_start');
      window = clipWindow({ start, end }, program.start_date, program.end_date);
    } else {
      const asOf = dateOnly(new Date());
      const raw = periodWindow(periodKey(asOf, program.period_type), program.period_type);
      window = raw ? clipWindow(raw, program.start_date, program.end_date) : null;
    }
    if (!window) throw new BadRequestException('The period does not overlap the programme window');
    return this.calculateAccrualForWindow(orgId, program, tiers, window, user.id);
  }

  async listAccruals(
    orgId: string,
    filters: { program_id?: string; status?: string; from?: string; to?: string } = {},
  ) {
    const qb = this.accrualRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.program_id) qb.andWhere('a.program_id = :programId', { program_id: filters.program_id });
    if (filters.status) qb.andWhere('a.status = :status', { status: filters.status });
    if (filters.from) qb.andWhere('a.period_end >= :from', { from: filters.from });
    if (filters.to) qb.andWhere('a.period_start <= :to', { to: filters.to });
    return qb.orderBy('a.period_start', 'DESC').take(1000).getMany();
  }

  async postAccrual(user: any, id: string) {
    const orgId = user.organization_id as string;
    const accrual = await this.accrualRepo.findOne({ where: { id, organization_id: orgId } });
    if (!accrual) throw new NotFoundException('Rebate accrual not found');
    if (accrual.status !== 'draft') {
      throw new BadRequestException(`Only a draft accrual can be posted (current: ${accrual.status})`);
    }
    accrual.status = 'posted';
    accrual.posted_at = new Date();
    await this.accrualRepo.save(accrual);
    await this.audit(orgId, user.id, 'rebate_accrual.posted', 'rebate_accrual', id, {
      accrued_amount: accrual.accrued_amount,
      period_key: accrual.period_key,
    });
    await this.emit(orgId, 'rebate.accrual.posted', {
      accrualId: id,
      program_id: accrual.program_id,
      amount: accrual.accrued_amount,
    });
    return accrual;
  }

  async reverseAccrual(user: any, id: string) {
    const orgId = user.organization_id as string;
    const accrual = await this.accrualRepo.findOne({ where: { id, organization_id: orgId } });
    if (!accrual) throw new NotFoundException('Rebate accrual not found');
    if (!['draft', 'posted'].includes(accrual.status)) {
      throw new ConflictException('A claimed or settled accrual must be released through its claim first');
    }
    accrual.status = 'reversed';
    await this.accrualRepo.save(accrual);
    await this.audit(orgId, user.id, 'rebate_accrual.reversed', 'rebate_accrual', id);
    return accrual;
  }

  async generateAccruals(user: any, programId: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body || {});
    const program = await this.findProgram(orgId, programId);
    const tiers = await this.tiersFor(orgId, programId);
    if (!tiers.length) throw new BadRequestException('The programme has no tiers');
    const includeCurrent = source.include_current === true;
    const asOf = dateOnly(new Date());
    const keys = enumeratePeriods(program.start_date, program.end_date, program.period_type);
    const results: Array<{ period_key: string; status: string; accrual_id?: string; amount?: number }> = [];
    let created = 0;
    let skipped = 0;
    for (const key of keys) {
      if (results.length >= 36) break;
      const raw = periodWindow(key, program.period_type);
      if (!raw) continue;
      const window = clipWindow(raw, program.start_date, program.end_date);
      if (!window) continue;
      if (!includeCurrent && periodState(window, asOf) !== 'closed') {
        skipped += 1;
        results.push({ period_key: key, status: 'skipped_open_period' });
        continue;
      }
      const existing = await this.accrualRepo.findOne({
        where: { organization_id: orgId, program_id: programId, period_key: key },
      });
      if (existing && existing.status !== 'draft') {
        skipped += 1;
        results.push({ period_key: key, status: existing.status, accrual_id: existing.id });
        continue;
      }
      try {
        const accrual = await this.calculateAccrualForWindow(orgId, program, tiers, window, user.id);
        created += 1;
        results.push({
          period_key: key,
          status: accrual.status,
          accrual_id: accrual.id,
          amount: accrual.accrued_amount,
        });
      } catch (error) {
        results.push({ period_key: key, status: `failed: ${String((error as Error).message || error)}` });
      }
    }
    return { created, skipped, periods: results };
  }

  async forecastProgram(orgId: string, programId: string) {
    const program = await this.findProgram(orgId, programId);
    const tiers = await this.tiersFor(orgId, programId);
    const asOf = dateOnly(new Date());
    const effectiveEnd = program.end_date < asOf ? program.end_date : asOf;
    const transactions = await this.transactionRepo.find({
      where: {
        organization_id: orgId,
        program_id: programId,
        status: 'eligible',
        transaction_date: Between(program.start_date, effectiveEnd),
      },
    });
    const spendToDate = round2(
      transactions.reduce((acc, transaction) => acc + Number(transaction.base_amount || 0), 0),
    );
    const start = new Date(`${program.start_date}T00:00:00Z`).getTime();
    const end = new Date(`${program.end_date}T00:00:00Z`).getTime();
    const cursor = new Date(`${effectiveEnd}T00:00:00Z`).getTime();
    const totalDays = Math.max(1, Math.round((end - start) / 86_400_000) + 1);
    const elapsedDays = Math.max(1, Math.min(totalDays, Math.round((cursor - start) / 86_400_000) + 1));
    const projectedSpend = straightLineForecast(spendToDate, elapsedDays, totalDays);
    const tierRules = tiers.map((tier) => ({
      id: tier.id,
      tier_order: tier.tier_order,
      threshold_from: Number(tier.threshold_from),
      threshold_to: tier.threshold_to === null ? null : Number(tier.threshold_to),
      rate_percent: Number(tier.rate_percent),
      flat_amount: Number(tier.flat_amount),
      description: tier.description,
    }));
    const earnedToDate = calculateRebate({
      eligible_spend: spendToDate,
      tiers: tierRules,
      mode: program.tier_mode,
      minimum_spend: Number(program.minimum_spend),
      cap_amount: program.cap_amount === null ? null : Number(program.cap_amount),
      baseline_spend: Number(program.baseline_spend),
    });
    const projected = calculateRebate({
      eligible_spend: projectedSpend,
      tiers: tierRules,
      mode: program.tier_mode,
      minimum_spend: Number(program.minimum_spend),
      cap_amount: program.cap_amount === null ? null : Number(program.cap_amount),
      baseline_spend: Number(program.baseline_spend),
    });
    const progress = tierProgress(spendToDate, tierRules);
    return {
      program_id: program.id,
      program_name: program.name,
      as_of: asOf,
      total_days: totalDays,
      elapsed_days: elapsedDays,
      elapsed_percent: round2((elapsedDays / totalDays) * 100),
      spend_to_date: spendToDate,
      projected_spend: projectedSpend,
      target_spend: Number(program.target_spend),
      target_attainment_percent:
        Number(program.target_spend) > 0 ? round2((projectedSpend / Number(program.target_spend)) * 100) : null,
      earned_to_date: earnedToDate.earned_amount,
      projected_rebate: projected.earned_amount,
      projected_margin_percent:
        projectedSpend > 0 ? round2((projected.earned_amount / projectedSpend) * 100) : 0,
      tier_progress: progress,
      calculation: projected,
      generated_at: new Date().toISOString(),
    };
  }

  private async activeClaimsForProgram(orgId: string, programId: string): Promise<RebateClaim[]> {
    return this.claimRepo.find({
      where: { organization_id: orgId, program_id: programId },
    });
  }

  async listClaims(
    orgId: string,
    filters: { program_id?: string; status?: string; q?: string } = {},
  ) {
    const qb = this.claimRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.program_id) qb.andWhere('c.program_id = :programId', { program_id: filters.program_id });
    if (filters.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.q) qb.andWhere('LOWER(c.claim_number) LIKE :q', { q: `%${filters.q.toLowerCase()}%` });
    return qb.orderBy('c.created_at', 'DESC').take(500).getMany();
  }

  async createClaim(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['program_id', 'period_from', 'period_to'], 'rebate claim');
    const programId = String(source.program_id);
    const program = await this.findProgram(orgId, programId);
    const periodFrom = isoField(source.period_from, 'period_from', true) as string;
    const periodTo = isoField(source.period_to, 'period_to', true) as string;
    if (periodTo < periodFrom) throw new BadRequestException('period_to cannot be before period_from');
    const claims = await this.activeClaimsForProgram(orgId, programId);
    for (const claim of claims) {
      if (!ACTIVE_CLAIM_STATUSES.includes(claim.status)) continue;
      if (claim.period_from <= periodTo && claim.period_to >= periodFrom) {
        throw new ConflictException(
          `Claim ${claim.claim_number} already covers an overlapping period (${claim.period_from} to ${claim.period_to})`,
        );
      }
    }
    const accruals = await this.accrualRepo.find({
      where: {
        organization_id: orgId,
        program_id: programId,
        status: 'posted',
      },
      order: { period_start: 'ASC' },
    });
    const eligible = accruals.filter(
      (accrual) => accrual.period_start >= periodFrom && accrual.period_end <= periodTo,
    );
    if (!eligible.length) {
      throw new BadRequestException('No posted accruals fall inside the requested period');
    }
    const claimedAmount = round2(
      eligible.reduce((acc, accrual) => acc + Number(accrual.accrued_amount || 0), 0),
    );
    if (claimedAmount <= 0) throw new BadRequestException('The selected accruals total zero');
    const claim = this.claimRepo.create({
      organization_id: orgId,
      claim_number: documentNumber('CLM'),
      program_id: program.id,
      period_from: periodFrom,
      period_to: periodTo,
      claimed_amount: claimedAmount,
      approved_amount: 0,
      settled_amount: 0,
      status: 'draft',
      notes: String(source.notes || '').slice(0, 4000),
      created_by: user.id || null,
    });
    await this.claimRepo.save(claim);
    await this.audit(orgId, user.id, 'rebate_claim.created', 'rebate_claim', claim.id, {
      program_id: program.id,
      claimed_amount: claimedAmount,
      accrual_ids: eligible.map((accrual) => accrual.id),
    });
    return { ...claim, accrual_ids: eligible.map((accrual) => accrual.id) };
  }

  async submitClaim(user: any, id: string) {
    const orgId = user.organization_id as string;
    const claim = await this.findClaim(orgId, id);
    if (claim.status !== 'draft') {
      throw new BadRequestException(`Only a draft claim can be submitted (current: ${claim.status})`);
    }
    const accruals = await this.accrualRepo.find({
      where: { organization_id: orgId, program_id: claim.program_id, status: 'posted' },
    });
    const selected = accruals.filter(
      (accrual) => accrual.period_start >= claim.period_from && accrual.period_end <= claim.period_to,
    );
    if (!selected.length) throw new BadRequestException('No posted accruals remain for this claim');
    const total = round2(selected.reduce((acc, accrual) => acc + Number(accrual.accrued_amount || 0), 0));
    await this.dataSource.transaction(async (manager) => {
      const accrualRepo = manager.getRepository(RebateAccrual);
      for (const accrual of selected) {
        accrual.status = 'claimed';
        accrual.claim_id = claim.id;
        await accrualRepo.save(accrual);
      }
      claim.claimed_amount = total;
      claim.status = 'submitted';
      claim.submitted_by = user.id || null;
      claim.submitted_at = new Date();
      await manager.getRepository(RebateClaim).save(claim);
    });
    await this.audit(orgId, user.id, 'rebate_claim.submitted', 'rebate_claim', id, {
      claimed_amount: total,
    });
    await this.emit(orgId, 'rebate.claim.submitted', { claim_id: id, amount: total });
    return claim;
  }

  async reviewClaim(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const decision = requireEnum(
      source.decision,
      'decision',
      ['approved', 'partially_approved', 'rejected'] as const,
    );
    const claim = await this.findClaim(orgId, id);
    if (!['submitted', 'under_review'].includes(claim.status)) {
      throw new BadRequestException(`Only a submitted claim can be reviewed (current: ${claim.status})`);
    }
    if (claim.submitted_by && claim.submitted_by === user.id) {
      throw new ConflictException('The submitter cannot review their own claim');
    }
    const approvedAmount =
      decision === 'rejected'
        ? 0
        : (optionalMoney(source.approved_amount, 'approved_amount', {
            required: true,
            min: 0,
          }) as number);
    if (decision !== 'rejected' && approvedAmount > Number(claim.claimed_amount)) {
      throw new BadRequestException('approved_amount cannot exceed the claimed amount');
    }
    if (decision === 'approved' && approvedAmount !== Number(claim.claimed_amount)) {
      throw new BadRequestException('An approved claim must approve the full claimed amount');
    }
    if (decision === 'partially_approved' && approvedAmount <= 0) {
      throw new BadRequestException('A partially approved amount must be greater than zero');
    }
    if (decision === 'partially_approved' && approvedAmount >= Number(claim.claimed_amount)) {
      throw new BadRequestException('Use approved when the full amount is approved');
    }
    await this.dataSource.transaction(async (manager) => {
      const accrualRepo = manager.getRepository(RebateAccrual);
      claim.status = decision;
      claim.approved_amount = round2(approvedAmount);
      claim.reviewed_by = user.id || null;
      claim.reviewed_at = new Date();
      claim.reviewer_notes = String(source.notes || '').slice(0, 4000);
      if (decision === 'rejected') {
        const accruals = await accrualRepo.find({
          where: {
            organization_id: orgId,
            program_id: claim.program_id,
            claim_id: claim.id,
          },
        });
        for (const accrual of accruals) {
          accrual.status = 'posted';
          accrual.claim_id = null;
          await accrualRepo.save(accrual);
        }
      }
      await manager.getRepository(RebateClaim).save(claim);
    });
    await this.audit(orgId, user.id, `rebate_claim.${decision}`, 'rebate_claim', id, {
      approved_amount: claim.approved_amount,
    });
    await this.emit(orgId, `rebate.claim.${decision}`, {
      claim_id: id,
      approved_amount: claim.approved_amount,
    });
    return claim;
  }

  async settleClaim(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const claim = await this.findClaim(orgId, id);
    if (!['approved', 'partially_approved'].includes(claim.status)) {
      throw new BadRequestException(`Only an approved claim can be settled (current: ${claim.status})`);
    }
    const reference = requireString(source.settlement_reference, 'settlement_reference', {
      required: true,
      max: 160,
    }) as string;
    const settledAmount = optionalMoney(
      source.settled_amount ?? claim.approved_amount,
      'settled_amount',
      { required: true, min: 0 },
    ) as number;
    if (settledAmount > Number(claim.approved_amount)) {
      throw new BadRequestException('settled_amount cannot exceed the approved amount');
    }
    await this.dataSource.transaction(async (manager) => {
      const accrualRepo = manager.getRepository(RebateAccrual);
      const accruals = await accrualRepo.find({
        where: { organization_id: orgId, program_id: claim.program_id, claim_id: claim.id },
      });
      for (const accrual of accruals) {
        accrual.status = 'settled';
        await accrualRepo.save(accrual);
      }
      claim.status = 'settled';
      claim.settled_amount = settledAmount;
      claim.settlement_reference = reference;
      const settledDate = isoField(source.settled_at, 'settled_at', false);
      claim.settled_at = settledDate ? new Date(`${settledDate}T00:00:00Z`) : new Date();
      await manager.getRepository(RebateClaim).save(claim);
    });
    await this.audit(orgId, user.id, 'rebate_claim.settled', 'rebate_claim', id, {
      settled_amount: settledAmount,
      settlement_reference: reference,
    });
    await this.emit(orgId, 'rebate.claim.settled', { claim_id: id, amount: settledAmount });
    return claim;
  }

  async cancelClaim(user: any, id: string) {
    const orgId = user.organization_id as string;
    const claim = await this.findClaim(orgId, id);
    if (!CLAIM_TRANSITIONS[claim.status].includes('cancelled')) {
      throw new BadRequestException(`A ${claim.status} claim cannot be cancelled`);
    }
    await this.dataSource.transaction(async (manager) => {
      const accrualRepo = manager.getRepository(RebateAccrual);
      const accruals = await accrualRepo.find({
        where: { organization_id: orgId, program_id: claim.program_id, claim_id: claim.id },
      });
      for (const accrual of accruals) {
        if (accrual.status === 'claimed') {
          accrual.status = 'posted';
          accrual.claim_id = null;
          await accrualRepo.save(accrual);
        }
      }
      claim.status = 'cancelled';
      await manager.getRepository(RebateClaim).save(claim);
    });
    await this.audit(orgId, user.id, 'rebate_claim.cancelled', 'rebate_claim', id);
    return claim;
  }

  async exportClaimsCsv(orgId: string) {
    const claims = await this.claimRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 5000,
    });
    const header = [
      'claim_number',
      'program_id',
      'period_from',
      'period_to',
      'claimed_amount',
      'approved_amount',
      'settled_amount',
      'status',
      'settlement_reference',
      'created_at',
    ];
    const rows = claims.map((claim) =>
      [
        claim.claim_number,
        claim.program_id,
        claim.period_from,
        claim.period_to,
        claim.claimed_amount,
        claim.approved_amount,
        claim.settled_amount,
        claim.status,
        claim.settlement_reference,
        claim.created_at?.toISOString?.() || claim.created_at,
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }

  async listChargebacks(
    orgId: string,
    filters: { status?: string; reason?: string; supplier_id?: string; q?: string } = {},
  ) {
    const qb = this.chargebackRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('c.status = :status', { status: filters.status });
    if (filters.reason) qb.andWhere('c.reason_code = :reason', { reason: filters.reason });
    if (filters.supplier_id) qb.andWhere('c.supplier_id = :supplierId', { supplier_id: filters.supplier_id });
    if (filters.q) {
      qb.andWhere(
        '(LOWER(c.chargeback_number) LIKE :q OR LOWER(c.supplier_name) LIKE :q OR LOWER(c.source_reference) LIKE :q)',
        { q: `%${filters.q.trim().toLowerCase()}%` },
      );
    }
    const rows = await qb.orderBy('c.created_at', 'DESC').take(1000).getMany();
    return rows.map((row) => {
      const aging = chargebackAging(row.created_at, new Date(), row.due_date);
      return {
        ...row,
        outstanding_amount: chargebackOutstanding(row.amount, row.recovered_amount),
        recovery_rate: chargebackRecoveryRate(row.amount, row.recovered_amount),
        days_outstanding: aging.days_outstanding,
        aging_bucket: aging.bucket,
        overdue_days: aging.overdue_days,
      };
    });
  }

  async getChargebackSummary(orgId: string) {
    const rows = await this.chargebackRepo.find({ where: { organization_id: orgId }, take: 5000 });
    const open = rows.filter((row) => !['rejected', 'recovered', 'written_off'].includes(row.status));
    const recoveryDays = rows
      .filter((row) => row.resolved_at && row.created_at)
      .map((row) =>
        Math.max(0, Math.round((new Date(row.resolved_at).getTime() - new Date(row.created_at).getTime()) / 86_400_000)),
      );
    return {
      total: rows.length,
      open: open.length,
      exposure: round2(open.reduce((acc, row) => acc + chargebackOutstanding(row.amount, row.recovered_amount), 0)),
      total_amount: round2(rows.reduce((acc, row) => acc + Number(row.amount || 0), 0)),
      total_recovered: round2(rows.reduce((acc, row) => acc + Number(row.recovered_amount || 0), 0)),
      recovery_rate: chargebackRecoveryRate(
        rows.reduce((acc, row) => acc + Number(row.amount || 0), 0),
        rows.reduce((acc, row) => acc + Number(row.recovered_amount || 0), 0),
      ),
      average_days_to_resolve: averageDays(recoveryDays),
      by_status: rows.reduce<Record<string, number>>((acc, row) => {
        acc[row.status] = (acc[row.status] || 0) + 1;
        return acc;
      }, {}),
    };
  }

  async createChargeback(user: any, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    requireFields(source, ['reason_code', 'amount'], 'chargeback');
    const supplierName = String(source.supplier_name || '').trim().slice(0, 240);
    if (!source.supplier_id && !supplierName) {
      throw new BadRequestException('supplier_id or supplier_name is required');
    }
    const amount = optionalMoney(source.amount, 'amount', { required: true, min: 0.01 }) as number;
    const dueDate = isoField(source.due_date, 'due_date', false);
    const chargeback = this.chargebackRepo.create({
      organization_id: orgId,
      chargeback_number: documentNumber('CBK'),
      supplier_id: source.supplier_id ? String(source.supplier_id) : null,
      supplier_name: supplierName,
      source_type: requireEnum(
        source.source_type ?? 'manual',
        'source_type',
        CHARGEBACK_SOURCE_TYPES,
      ) as ChargebackSourceType,
      source_reference: String(source.source_reference || '').slice(0, 160),
      reason_code: requireEnum(source.reason_code, 'reason_code', CHARGEBACK_REASON_CODES) as ChargebackReasonCode,
      description: String(source.description || '').slice(0, 4000),
      amount,
      recovered_amount: 0,
      currency: String(source.currency || 'INR').trim().toUpperCase().slice(0, 10),
      evidence_reference: String(source.evidence_reference || '').slice(0, 500),
      status: 'open',
      assigned_to: source.assigned_to ? String(source.assigned_to) : null,
      due_date: dueDate,
      created_by: user.id || null,
    });
    await this.chargebackRepo.save(chargeback);
    await this.audit(orgId, user.id, 'chargeback.created', 'chargeback', chargeback.id, {
      amount,
      reason_code: chargeback.reason_code,
    });
    await this.emit(orgId, 'rebate.chargeback.created', {
      chargebackId: chargeback.id,
      amount,
    });
    return chargeback;
  }

  async updateChargeback(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const chargeback = await this.findChargeback(orgId, id);
    if (['recovered', 'written_off', 'rejected'].includes(chargeback.status)) {
      throw new ConflictException('A closed chargeback cannot be edited');
    }
    for (const field of ['description', 'evidence_reference', 'resolution_notes']) {
      if (source[field] !== undefined) (chargeback as any)[field] = String(source[field]);
    }
    if (source.assigned_to !== undefined) {
      chargeback.assigned_to = source.assigned_to ? String(source.assigned_to) : null;
    }
    if (source.due_date !== undefined) chargeback.due_date = isoField(source.due_date, 'due_date', false);
    if (source.amount !== undefined && ['open', 'investigating'].includes(chargeback.status)) {
      const amount = optionalMoney(source.amount, 'amount', { required: true, min: 0.01 }) as number;
      if (amount < Number(chargeback.recovered_amount)) {
        throw new BadRequestException('amount cannot be less than the already recovered amount');
      }
      chargeback.amount = amount;
    }
    await this.chargebackRepo.save(chargeback);
    await this.audit(orgId, user.id, 'chargeback.updated', 'chargeback', id);
    return chargeback;
  }

  async setChargebackStatus(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const status = requireEnum(source.status, 'status', CHARGEBACK_STATUSES) as ChargebackStatus;
    const chargeback = await this.findChargeback(orgId, id);
    if (!CHARGEBACK_TRANSITIONS[chargeback.status].includes(status)) {
      throw new BadRequestException(`Cannot move chargeback from ${chargeback.status} to ${status}`);
    }
    if (status === 'partially_recovered' || status === 'recovered') {
      throw new BadRequestException('Use the recover endpoint to record a recovery amount');
    }
    if (status === 'written_off' && !String(source.notes || '').trim()) {
      throw new BadRequestException('A written-off chargeback needs a resolution note');
    }
    chargeback.status = status;
    if (source.notes !== undefined) chargeback.resolution_notes = String(source.notes).slice(0, 4000);
    if (['rejected', 'written_off'].includes(status)) chargeback.resolved_at = new Date();
    await this.chargebackRepo.save(chargeback);
    await this.audit(orgId, user.id, `chargeback.${status}`, 'chargeback', id);
    await this.emit(orgId, `rebate.chargeback.${status}`, { chargebackId: id });
    return chargeback;
  }

  async recoverChargeback(user: any, id: string, body: any) {
    const orgId = user.organization_id as string;
    const source = objectBody(body);
    const chargeback = await this.findChargeback(orgId, id);
    if (!['approved', 'partially_recovered'].includes(chargeback.status)) {
      throw new ConflictException('Only an approved chargeback can receive a recovery');
    }
    const amount = optionalMoney(source.amount, 'amount', { required: true, min: 0.01 }) as number;
    const remaining = chargebackOutstanding(chargeback.amount, chargeback.recovered_amount);
    if (amount > remaining) {
      throw new BadRequestException(`Recovery exceeds the outstanding balance of ${remaining}`);
    }
    chargeback.recovered_amount = round2(Number(chargeback.recovered_amount) + amount);
    chargeback.status =
      chargebackOutstanding(chargeback.amount, chargeback.recovered_amount) === 0
        ? 'recovered'
        : 'partially_recovered';
    if (source.notes !== undefined) chargeback.resolution_notes = String(source.notes).slice(0, 4000);
    if (chargeback.status === 'recovered') chargeback.resolved_at = new Date();
    await this.chargebackRepo.save(chargeback);
    await this.audit(orgId, user.id, 'chargeback.recovered', 'chargeback', id, {
      amount,
      outstanding: chargebackOutstanding(chargeback.amount, chargeback.recovered_amount),
    });
    await this.emit(orgId, 'rebate.chargeback.recovered', {
      chargebackId: id,
      amount,
    });
    return chargeback;
  }

  async exportChargebacksCsv(orgId: string) {
    const rows = await this.chargebackRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
      take: 5000,
    });
    const header = [
      'chargeback_number',
      'supplier_name',
      'reason_code',
      'source_type',
      'source_reference',
      'amount',
      'recovered_amount',
      'outstanding',
      'status',
      'due_date',
      'created_at',
    ];
    const lines = rows.map((row) =>
      [
        row.chargeback_number,
        row.supplier_name,
        row.reason_code,
        row.source_type,
        row.source_reference,
        row.amount,
        row.recovered_amount,
        chargebackOutstanding(row.amount, row.recovered_amount),
        row.status,
        row.due_date || '',
        row.created_at?.toISOString?.() || row.created_at,
      ]
        .map(escapeCsv)
        .join(','),
    );
    return [header.join(','), ...lines].join('\n');
  }

  /**
   * Daily housekeeping: programmes past their end date become expired and
   * posted accruals past their settlement terms surface as claim candidates.
   * Draft accruals are never posted automatically.
   */
  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async expiryAndSettlementSweep(): Promise<void> {
    const today = dateOnly(new Date());
    try {
      const expiring = await this.programRepo
        .createQueryBuilder('p')
        .where("p.status = 'active'")
        .andWhere('p.end_date < :today', { today })
        .getMany();
      for (const program of expiring) {
        program.status = 'expired';
        await this.programRepo.save(program);
        await this.audit(program.organization_id, undefined, 'rebate_program.expired', 'rebate_program', program.id, {
          automatic: true,
        });
        await this.emit(program.organization_id, 'rebate.program.expired', { program_id: program.id });
      }
      if (expiring.length) {
        this.logger.log(`Expired ${expiring.length} rebate programme(s)`);
      }
    } catch (error) {
      this.logger.warn(`Rebate expiry sweep failed: ${String(error)}`);
    }
  }
}
