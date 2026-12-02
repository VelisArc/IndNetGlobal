// @ts-nocheck
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  requireEnum,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { AssetMovement } from './entities/asset-movement.entity';
import { DepreciationEntry } from './entities/depreciation-entry.entity';
import { DepreciationRun } from './entities/depreciation-run.entity';
import { FixedAsset } from './entities/fixed-asset.entity';
import {
  impairmentCharge,
  disposalImpact,
  periodCharge,
  round,
  straightLineAnnualRate,
} from './depreciation-math.util';

interface Actor {
  id?: string;
  organization_id: string;
}

export interface RegisterRow {
  asset: FixedAsset;
  /** Remaining depreciable base. */
  remaining: number;
  /** Monthly charge at the current configuration. */
  monthly_charge: number;
  /** Straight-line annual rate (percent), 0 for other methods. */
  annual_rate: number;
  /** Months of life remaining at the monthly charge. */
  months_remaining: number;
  /** 0-1 progress through the depreciable base. */
  life_fraction: number;
}

/**
 * Fixed-asset register and depreciation engine.
 *
 * The engine maintains `accumulated_depreciation` / `book_value` directly on the
 * register row, which makes a read cheap and makes it impossible for the register
 * and the ledger to disagree. A posted run is immutable: reversing means writing
 * a new reversal entry, never editing the original.
 */
@Injectable()
export class DepreciationService {
  private readonly logger = new Logger(DepreciationService.name);

  constructor(
    @InjectRepository(FixedAsset)
    private readonly assetRepository: Repository<FixedAsset>,
    @InjectRepository(DepreciationRun)
    private readonly runRepository: Repository<DepreciationRun>,
    @InjectRepository(DepreciationEntry)
    private readonly entryRepository: Repository<DepreciationEntry>,
    @InjectRepository(AssetMovement)
    private readonly movementRepository: Repository<AssetMovement>,
    private readonly auditService: AuditService,
  ) {}

  // ------------------------------------------------------------------ reads

  async summarize(organizationId: string): Promise<Record<string, unknown>> {
    const rows = await this.register(organizationId);
    const byStatus = new Map<string, number>();
    const byCategory = new Map<string, number>();
    let cost = 0;
    let accumulated = 0;
    let book = 0;
    let monthly = 0;
    for (const row of rows) {
      cost += Number(row.asset.cost) || 0;
      accumulated += Number(row.asset.accumulated_depreciation) || 0;
      book += Number(row.asset.book_value) || 0;
      monthly += row.monthly_charge;
      const status = row.asset.status;
      byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
      byCategory.set(row.asset.category, (byCategory.get(row.asset.category) ?? 0) + 1);
    }
    const depreciable = rows.filter((row) => !row.asset.book_value || Number(row.asset.book_value) > 0);
    const fullyDepreciated = rows.filter((row) => row.life_fraction >= 1).length;

    return {
      assets: rows.length,
      active_assets: byStatus.get('active') ?? 0,
      under_construction: byStatus.get('under_construction') ?? 0,
      disposed_assets: (byStatus.get('disposed') ?? 0) + (byStatus.get('written_off') ?? 0),
      impaired_assets: byStatus.get('impaired') ?? 0,
      gross_cost: round(cost, 2),
      accumulated_depreciation: round(accumulated, 2),
      net_book_value: round(book, 2),
      monthly_charge: round(monthly, 2),
      annual_charge: round(monthly * 12, 2),
      depreciable_assets: depreciable.length,
      fully_depreciated: fullyDepreciated,
      by_category: Object.fromEntries([...byCategory.entries()].sort((a, b) => b[1] - a[1])),
      by_status: Object.fromEntries([...byStatus.entries()]),
    };
  }

  async register(organizationId: string): Promise<RegisterRow[]> {
    const assets = await this.assetRepository.find({
      where: { organization_id: organizationId },
      order: { asset_code: 'ASC' },
    });
    return assets.map((asset) => {
      const remaining = round(
        Math.max(
          (Number(asset.cost) || 0) - (Number(asset.accumulated_depreciation) || 0),
          0,
        ),
        2,
      );
      const charge = periodCharge(
        {
          cost: Number(asset.cost) || 0,
          salvage_value: Number(asset.salvage_value) || 0,
          useful_life_months: Number(asset.useful_life_months) || 0,
          rate_percent: Number(asset.rate_percent) || 0,
          method: asset.method,
          total_quantity: Number(asset.total_quantity) || 0,
          produced_quantity: Number(asset.produced_quantity) || 0,
        },
        Number(asset.accumulated_depreciation) || 0,
      );
      return {
        asset,
        remaining,
        monthly_charge: charge.amount,
        annual_rate:
          asset.method === 'straight_line'
            ? straightLineAnnualRate(Number(asset.useful_life_months) || 0)
            : 0,
        months_remaining:
          charge.amount > 0 ? Math.ceil(remaining / charge.amount) : remaining > 0 ? 0 : 0,
        life_fraction: charge.life_fraction,
      };
    });
  }

  // ------------------------------------------------------------------ assets

  async createAsset(actor: Actor, body: Record<string, unknown>): Promise<FixedAsset> {
    const assetCode = requireString(body?.asset_code, 'asset_code', { required: true, max: 60 });
    const name = requireString(body?.name, 'name', { required: true, min: 2, max: 250 });
    const cost = requireNumber(body?.cost, 'cost', { required: true, min: 0 });
    const salvageValue = requireNumber(body?.salvage_value, 'salvage_value', { min: 0 }) ?? 0;
    if ((salvageValue as number) > (cost as number)) {
      throw new BadRequestException('salvage_value cannot exceed cost');
    }
    const usefulLife = Math.trunc(
      requireNumber(body?.useful_life_months, 'useful_life_months', { min: 0, max: 1200 }) ?? 60,
    );
    const method = requireEnum(body?.method, 'method', [
      'straight_line',
      'declining_balance',
      'units_of_production',
      'none',
    ]);
    if (method !== 'none' && usefulLife <= 0) {
      throw new BadRequestException('useful_life_months is required for a depreciable asset');
    }
    const capitalizedAt = optionalDate(body?.capitalized_date, 'capitalized_date') ?? new Date();
    const inServiceAt = optionalDate(body?.in_service_date, 'in_service_date');
    if (inServiceAt && inServiceAt.getTime() < capitalizedAt.getTime()) {
      throw new BadRequestException('in_service_date cannot precede capitalized_date');
    }

    const existing = await this.assetRepository.findOne({
      where: { organization_id: actor.organization_id, asset_code: assetCode as string },
    });
    if (existing) {
      throw new BadRequestException(`Asset code "${assetCode}" is already on the register`);
    }

    const asset = this.assetRepository.create({
      organization_id: actor.organization_id,
      asset_code: assetCode as string,
      name: name as string,
      description: requireString(body?.description, 'description', { max: 2000 }) ?? '',
      category: requireString(body?.category, 'category', { max: 40 }) ?? 'other',
      source_reference: (requireString(body?.source_reference, 'source_reference', { max: 64 }) ?? null) as string | null,
      capitalized_date: capitalizedAt.toISOString().slice(0, 10),
      in_service_date: inServiceAt ? inServiceAt.toISOString().slice(0, 10) : null,
      custodian: requireString(body?.custodian, 'custodian', { max: 120 }) ?? '',
      location: requireString(body?.location, 'location', { max: 120 }) ?? '',
      supplier_id: body?.supplier_id ? String(body.supplier_id) : null,
      supplier_name: requireString(body?.supplier_name, 'supplier_name', { max: 250 }) ?? '',
      currency: requireString(body?.currency, 'currency', { max: 10 }) ?? 'INR',
      cost: cost as number,
      salvage_value: salvageValue as number,
      method,
      useful_life_months: usefulLife,
      rate_percent:
        requireNumber(body?.rate_percent, 'rate_percent', { min: 0, max: 100 }) ??
        (method === 'declining_balance' ? 20 : 0),
      total_quantity:
        requireNumber(body?.total_quantity, 'total_quantity', { min: 0, max: 1e15 }) ?? 0,
      accumulated_depreciation: 0,
      book_value: cost as number,
      status: requireEnum(body?.status, 'status', [
        'active',
        'under_construction',
        'idle',
        'impaired',
        'disposed',
        'written_off',
      ]),
      notes: requireString(body?.notes, 'notes', { max: 2000 }) ?? '',
    });
    const saved = await this.assetRepository.save(asset);
    await this.recordMovement(actor, saved, 'capitalized', 0, saved.cost, 0, saved.book_value, 'Asset capitalised');
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'fixed_asset.created',
      resource_type: 'fixed_asset',
      resource_id: saved.id,
      metadata: { asset_code: saved.asset_code, cost: saved.cost, method: saved.method },
    });
    return saved;
  }

  async updateAsset(actor: Actor, assetId: string, body: Record<string, unknown>): Promise<FixedAsset> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Fixed asset not found');
    if (asset.status === 'disposed' || asset.status === 'written_off') {
      throw new BadRequestException('A disposed asset can no longer be edited');
    }

    const nextCost =
      body?.cost === undefined ? asset.cost : (requireNumber(body.cost, 'cost', { min: 0 }) as number);
    const nextSalvage =
      body?.salvage_value === undefined
        ? asset.salvage_value
        : (requireNumber(body.salvage_value, 'salvage_value', { min: 0 }) as number);
    if ((nextSalvage as number) > (nextCost as number)) {
      throw new BadRequestException('salvage_value cannot exceed cost');
    }

    // A cost change is a revaluation, not a silent edit: it is recorded and the
    // book value moves with it.
    const costChanged = (nextCost as number) !== Number(asset.cost);
    const before = { cost: Number(asset.cost), book: Number(asset.book_value) };

    if (body?.name !== undefined) asset.name = requireString(body.name, 'name', { min: 2, max: 250 }) as string;
    if (body?.description !== undefined) asset.description = requireString(body.description, 'description', { max: 2000 }) ?? '';
    if (body?.category !== undefined) asset.category = requireString(body.category, 'category', { max: 40 }) as string;
    if (body?.custodian !== undefined) asset.custodian = requireString(body.custodian, 'custodian', { max: 120 }) ?? '';
    if (body?.location !== undefined) asset.location = requireString(body.location, 'location', { max: 120 }) ?? '';
    if (body?.notes !== undefined) asset.notes = requireString(body.notes, 'notes', { max: 2000 }) ?? '';
    if (body?.status !== undefined) {
      asset.status = requireEnum(body.status, 'status', [
        'active',
        'under_construction',
        'idle',
        'impaired',
        'disposed',
        'written_off',
      ]);
    }
    if (body?.method !== undefined) {
      const method = requireEnum(body.method, 'method', [
        'straight_line',
        'declining_balance',
        'units_of_production',
        'none',
      ]);
      if (method !== asset.method && (Number(asset.accumulated_depreciation) || 0) > 0) {
        throw new BadRequestException(
          'The depreciation method cannot change once charges have been posted',
        );
      }
      asset.method = method;
    }
    if (body?.useful_life_months !== undefined) {
      const life = Math.trunc(requireNumber(body.useful_life_months, 'useful_life_months', { min: 0, max: 1200 }) ?? 0);
      if (asset.method !== 'none' && life <= 0) {
        throw new BadRequestException('useful_life_months is required for a depreciable asset');
      }
      asset.useful_life_months = life;
    }
    if (body?.rate_percent !== undefined) {
      asset.rate_percent = requireNumber(body.rate_percent, 'rate_percent', { min: 0, max: 100 }) ?? 0;
    }
    if (body?.total_quantity !== undefined) {
      asset.total_quantity = requireNumber(body.total_quantity, 'total_quantity', { min: 0, max: 1e15 }) ?? 0;
    }
    if (body?.in_service_date !== undefined) {
      asset.in_service_date = (optionalDate(body.in_service_date, 'in_service_date') ?? new Date()).toISOString().slice(0, 10);
    }
    if (body?.produced_quantity !== undefined) {
      asset.produced_quantity =
        requireNumber(body.produced_quantity, 'produced_quantity', { min: 0, max: 1e15 }) ?? 0;
    }

    asset.cost = nextCost as number;
    asset.salvage_value = nextSalvage as number;
    // Book value tracks cost only while nothing has been charged yet; after the
    // first charge the register is maintained by the depreciation runs.
    if ((Number(asset.accumulated_depreciation) || 0) === 0) {
      asset.book_value = nextCost as number;
    }

    const saved = await this.assetRepository.save(asset);
    if (costChanged) {
      await this.recordMovement(
        actor,
        saved,
        'revaluation',
        before.cost,
        saved.cost,
        before.book,
        saved.book_value,
        'Cost revalued on the register',
      );
    }
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'fixed_asset.updated',
      resource_type: 'fixed_asset',
      resource_id: saved.id,
      metadata: { cost_revalued: costChanged, cost: saved.cost },
    });
    return saved;
  }

  async transferAsset(actor: Actor, assetId: string, body: Record<string, unknown>): Promise<AssetMovement> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Fixed asset not found');
    const custodian = requireString(body?.custodian, 'custodian', { max: 120 });
    const location = requireString(body?.location, 'location', { max: 120 });
    if (!custodian && !location) {
      throw new BadRequestException('Provide a custodian or a location to transfer to');
    }
    if (custodian) asset.custodian = custodian;
    if (location) asset.location = location;
    const saved = await this.assetRepository.save(asset);
    const movement = await this.recordMovement(
      actor,
      saved,
      'transfer',
      Number(saved.cost) || 0,
      Number(saved.cost) || 0,
      Number(saved.book_value) || 0,
      Number(saved.book_value) || 0,
      `Transferred to ${custodian || location}`,
    );
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'fixed_asset.transferred',
      resource_type: 'fixed_asset',
      resource_id: saved.id,
      metadata: { custodian, location },
    });
    return movement;
  }

  async impairAsset(actor: Actor, assetId: string, body: Record<string, unknown>): Promise<FixedAsset> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Fixed asset not found');
    const recoverable = requireNumber(body?.recoverable_amount, 'recoverable_amount', {
      required: true,
      min: 0,
    }) as number;
    if (recoverable > Number(asset.book_value)) {
      throw new BadRequestException('recoverable_amount cannot exceed the current book value');
    }
    const charge = impairmentCharge(Number(asset.book_value) || 0, recoverable);
    if (charge <= 0) {
      throw new BadRequestException('This asset is already not impaired');
    }
    const before = Number(asset.book_value) || 0;
    asset.book_value = round(before - charge, 2);
    asset.status = 'impaired';
    const saved = await this.assetRepository.save(asset);
    await this.recordMovement(
      actor,
      saved,
      'impairment',
      before,
      saved.book_value,
      before,
      saved.book_value,
      requireString(body?.reason, 'reason', { max: 500 }) ?? 'Impairment recognised',
    );
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'fixed_asset.impaired',
      resource_type: 'fixed_asset',
      resource_id: saved.id,
      metadata: { recoverable_amount: recoverable, charge },
    });
    return saved;
  }

  async disposeAsset(actor: Actor, assetId: string, body: Record<string, unknown>): Promise<FixedAsset> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId, organization_id: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Fixed asset not found');
    if (asset.status === 'disposed' || asset.status === 'written_off') {
      throw new BadRequestException('This asset has already left the register');
    }
    const proceeds = requireNumber(body?.proceeds, 'proceeds', { min: 0 }) ?? 0;
    const impact = disposalImpact(
      Number(asset.cost) || 0,
      Number(asset.accumulated_depreciation) || 0,
      proceeds,
    );
    const before = Number(asset.book_value) || 0;
    asset.book_value = 0;
    asset.accumulated_depreciation = Number(asset.cost) || 0;
    asset.status = body?.write_off === true ? 'written_off' : 'disposed';
    const saved = await this.assetRepository.save(asset);
    await this.recordMovement(
      actor,
      saved,
      body?.write_off === true ? 'write_off' : 'disposal',
      before,
      0,
      before,
      0,
      `Disposed for ${round(proceeds, 2)} — book value ${impact.book_value}, ${
        impact.gain > 0 ? `gain ${impact.gain}` : `loss ${impact.loss}`
      }`,
    );
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'fixed_asset.disposed',
      resource_type: 'fixed_asset',
      resource_id: saved.id,
      metadata: { proceeds, book_value: impact.book_value, gain: impact.gain, loss: impact.loss },
    });
    return saved;
  }

  // ------------------------------------------------------------------- runs

  async listRuns(organizationId: string, status?: string): Promise<DepreciationRun[]> {
    if (status) {
      this.assertStatus(status);
      return this.runRepository.find({
        where: { organization_id: organizationId, status: status as DepreciationRun['status'] },
        order: { period_start: 'DESC' },
      });
    }
    return this.runRepository.find({
      where: { organization_id: organizationId },
      order: { period_start: 'DESC' },
    });
  }

  async listEntries(organizationId: string, runId: string): Promise<DepreciationEntry[]> {
    return this.entryRepository.find({
      where: { organization_id: organizationId, run_id: runId },
      order: { asset_code: 'ASC' },
    });
  }

  /**
   * Build a depreciation run for one period.
   *
   * The period is derived from the caller's month key, every eligible asset is
   * charged exactly once, and skipped assets are recorded with a reason rather
   * than silently omitted. Idempotency comes from the unique
   * (organisation, period) index: a second call for the same period is refused.
   */
  async runPeriod(
    actor: Actor,
    period: string,
  ): Promise<{ run: DepreciationRun; generated: number; skipped: number }> {
    const key = this.requirePeriod(period);
    const existing = await this.runRepository.findOne({
      where: { organization_id: actor.organization_id, period: key },
    });
    if (existing) {
      throw new BadRequestException(`Depreciation for ${key} has already been run`);
    }

    const { start, end, months } = this.periodBounds(key);
    const assets = await this.assetRepository.find({
      where: { organization_id: actor.organization_id },
      order: { asset_code: 'ASC' },
    });

    const run = this.runRepository.create({
      organization_id: actor.organization_id,
      period: key,
      period_start: start,
      period_end: end,
      created_by: actor.id ?? null,
    });
    const savedRun = await this.runRepository.save(run);

    let total = 0;
    let posted = 0;
    let skipped = 0;

    for (const asset of assets) {
      const book = Number(asset.book_value) || 0;
      const accumulated = Number(asset.accumulated_depreciation) || 0;
      const base = Math.max((Number(asset.cost) || 0) - accumulated, 0);

      let reason = '';
      if (asset.status === 'disposed' || asset.status === 'written_off') reason = 'Asset has left the register';
      else if (asset.status === 'under_construction') reason = 'Not yet in service';
      else if (asset.method === 'none') reason = 'Asset is not depreciable';
      else if (!asset.in_service_date) reason = 'No in-service date recorded';
      else if (asset.in_service_date > end) reason = 'In service after this period';
      else if (base <= 0.005) reason = 'Fully depreciated';
      else if (book <= 0.005) reason = 'No remaining book value';

      const charge = periodCharge(
        {
          cost: Number(asset.cost) || 0,
          salvage_value: Number(asset.salvage_value) || 0,
          useful_life_months: Number(asset.useful_life_months) || 0,
          rate_percent: Number(asset.rate_percent) || 0,
          method: asset.method,
          total_quantity: Number(asset.total_quantity) || 0,
          produced_quantity: 0,
        },
        accumulated,
      );

      // A partial first period is charged in proportion to the months in service.
      let amount = charge.amount;
      let note = reason;
      if (!reason && asset.in_service_date && asset.in_service_date > start) {
        const inServiceMonths = this.monthsBetween(asset.in_service_date, end);
        const scale = months > 0 ? clamp(inServiceMonths / months, 0, 1) : 1;
        amount = round(charge.amount * scale, 2);
        note = `Partial period: ${inServiceMonths} of ${months} month(s) in service`;
      }
      amount = round(Math.min(amount, Math.max(base, 0)), 2);

      if (reason || amount <= 0) {
        skipped += 1;
        await this.entryRepository.save(
          this.entryRepository.create({
            organization_id: actor.organization_id,
            run_id: savedRun.id,
            asset_id: asset.id,
            asset_code: asset.asset_code,
            asset_name: asset.name,
            period: key,
            method: asset.method,
            mode: 'charge',
            amount: 0,
            accumulated_before: accumulated,
            accumulated_after: accumulated,
            book_before: book,
            book_after: book,
            life_fraction: charge.life_fraction,
            skip_reason: reason || note || 'Charge resolves to zero',
          }),
        );
        continue;
      }

      const accumulatedAfter = round(accumulated + amount, 2);
      const bookAfter = round(Math.max((Number(asset.cost) || 0) - accumulatedAfter, 0), 2);
      asset.accumulated_depreciation = accumulatedAfter;
      asset.book_value = bookAfter;
      asset.last_depreciated_through = end;
      await this.assetRepository.save(asset);

      await this.entryRepository.save(
        this.entryRepository.create({
          organization_id: actor.organization_id,
          run_id: savedRun.id,
          asset_id: asset.id,
          asset_code: asset.asset_code,
          asset_name: asset.name,
          period: key,
          method: asset.method,
          mode: 'charge',
          amount,
          accumulated_before: accumulated,
          accumulated_after: accumulatedAfter,
          book_before: book,
          book_after: bookAfter,
          life_fraction: charge.life_fraction,
          skip_reason: note,
        }),
      );
      total += amount;
      posted += 1;
    }

    savedRun.asset_count = posted;
    savedRun.total_amount = round(total, 2);
    savedRun.skipped_count = skipped;
    await this.runRepository.save(savedRun);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'depreciation.run_created',
      resource_type: 'depreciation_run',
      resource_id: savedRun.id,
      metadata: { period: key, charged: posted, skipped, total_amount: savedRun.total_amount },
    });

    return { run: savedRun, generated: posted, skipped };
  }

  /** Post a draft run: it becomes part of the ledger and cannot be re-run. */
  async postRun(actor: Actor, runId: string): Promise<DepreciationRun> {
    const run = await this.runRepository.findOne({
      where: { id: runId, organization_id: actor.organization_id },
    });
    if (!run) throw new NotFoundException('Depreciation run not found');
    if (run.status !== 'draft') {
      throw new BadRequestException(`A run in "${run.status}" cannot be posted`);
    }
    run.status = 'posted';
    run.posted_by = actor.id ?? null;
    run.posted_at = new Date();
    const saved = await this.runRepository.save(run);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'depreciation.run_posted',
      resource_type: 'depreciation_run',
      resource_id: saved.id,
      metadata: { period: saved.period, total_amount: saved.total_amount },
    });
    return saved;
  }

  /**
   * Reverse a posted run by writing a mirror run of the opposite sign.
   *
   * The original is marked `reversed` but keeps its entries; the reversal run
   * holds the negative charges so the two runs net to zero on the ledger.
   */
  async reverseRun(actor: Actor, runId: string): Promise<DepreciationRun> {
    const run = await this.runRepository.findOne({
      where: { id: runId, organization_id: actor.organization_id },
    });
    if (!run) throw new NotFoundException('Depreciation run not found');
    if (run.status !== 'posted') {
      throw new BadRequestException('Only a posted run can be reversed');
    }
    const entries = await this.entryRepository.find({
      where: { organization_id: actor.organization_id, run_id: runId, mode: 'charge' },
    });

    const reversal = this.runRepository.create({
      organization_id: actor.organization_id,
      period: `${run.period}-REV`,
      period_start: run.period_start,
      period_end: run.period_end,
      asset_count: run.asset_count,
      total_amount: round(-Number(run.total_amount) || 0, 2),
      skipped_count: run.skipped_count,
      status: 'posted',
      posted_by: actor.id ?? null,
      posted_at: new Date(),
      created_by: actor.id ?? null,
    });
    const saved = await this.runRepository.save(reversal);

    for (const entry of entries) {
      if (entry.amount <= 0) continue;
      const asset = await this.assetRepository.findOne({
        where: { id: entry.asset_id, organization_id: actor.organization_id },
      });
      if (asset) {
        const accumulated = Math.max((Number(asset.accumulated_depreciation) || 0) - entry.amount, 0);
        asset.accumulated_depreciation = round(accumulated, 2);
        asset.book_value = round(Math.max((Number(asset.cost) || 0) - accumulated, 0), 2);
        await this.assetRepository.save(asset);
      }
      await this.entryRepository.save(
        this.entryRepository.create({
          organization_id: actor.organization_id,
          run_id: saved.id,
          asset_id: entry.asset_id,
          asset_code: entry.asset_code,
          asset_name: entry.asset_name,
          period: saved.period,
          method: entry.method,
          mode: 'reversal',
          amount: entry.amount,
          accumulated_before: entry.accumulated_after,
          accumulated_after: entry.accumulated_before,
          book_before: entry.book_after,
          book_after: entry.book_before,
          life_fraction: entry.life_fraction,
          skip_reason: `Reversal of run ${run.period}`,
        }),
      );
    }

    run.status = 'reversed';
    run.reversed_by = actor.id ?? null;
    run.reversed_at = new Date();
    await this.runRepository.save(run);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'depreciation.run_reversed',
      resource_type: 'depreciation_run',
      resource_id: runId,
      metadata: { reversal_run_id: saved.id, period: run.period, total: run.total_amount },
    });
    return saved;
  }

  async movements(organizationId: string, assetId: string): Promise<AssetMovement[]> {
    return this.movementRepository.find({
      where: { organization_id: organizationId, asset_id: assetId },
      order: { created_at: 'DESC' },
    });
  }

  // -------------------------------------------------------------- internals

  private async recordMovement(
    actor: Actor,
    asset: FixedAsset,
    kind: AssetMovement['kind'],
    costBefore: number,
    costAfter: number,
    bookBefore: number,
    bookAfter: number,
    detail: string,
  ): Promise<AssetMovement> {
    return this.movementRepository.save(
      this.movementRepository.create({
        organization_id: actor.organization_id,
        asset_id: asset.id,
        asset_code: asset.asset_code,
        kind,
        amount_before: round(costBefore, 2),
        amount_after: round(costAfter, 2),
        book_before: round(bookBefore, 2),
        book_after: round(bookAfter, 2),
        detail,
        created_by: actor.id ?? null,
      }),
    );
  }

  private requirePeriod(period: string): string {
    const value = String(period || '').trim();
    if (!/^\d{4}-\d{2}$/.test(value)) {
      throw new BadRequestException('period must be formatted as YYYY-MM');
    }
    const month = Number(value.slice(5, 7));
    if (month < 1 || month > 12) throw new BadRequestException('period month must be 1-12');
    return value;
  }

  private periodBounds(period: string): { start: string; end: string; months: number } {
    const year = Number(period.slice(0, 4));
    const month = Number(period.slice(5, 7));
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0));
    return {
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
      months: end.getUTCDate(),
    };
  }

  /** Whole months from `from` to `to`, floored and at least 0. */
  private monthsBetween(from: string, to: string): number {
    const start = new Date(`${from}T00:00:00Z`);
    const end = new Date(`${to}T00:00:00Z`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0;
    let months =
      (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      (end.getUTCMonth() - start.getUTCMonth());
    if (end.getUTCDate() < start.getUTCDate()) months -= 1;
    return Math.max(months, 0);
  }

  private assertStatus(status: string): void {
    requireEnum(status, 'status', ['draft', 'posted', 'reversed']);
  }
}