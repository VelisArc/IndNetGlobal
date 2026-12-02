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
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireBoolean,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  DRAWBACK_CLAIM_STATUSES,
  DRAWBACK_CLAIM_TYPES,
  DRAWBACK_RATE_SOURCES,
  DrawbackClaim,
  DrawbackClaimStatus,
  DrawbackClaimType,
  DrawbackLine,
  DrawbackRate,
  FTZ_ADMISSION_STATUSES,
  FTZ_ENTRY_TYPES,
  FTZ_INVENTORY_STATUSES,
  FTZ_SITE_STATUSES,
  FtzAdmission,
  FtzAdmissionStatus,
  FtzEntryType,
  FtzInventory,
  FtzSite,
  FtzSiteStatus,
} from './entities';
import {
  claimAging,
  drawbackAmount,
  filingDeadline,
  invertedTariffBenefit,
  isLateFiling,
  lineTotal,
  netRecoveryAfterFees,
  round2,
  utilizationPct,
  weightedAverageCost,
} from './ftz-drawback-math.util';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEK_RE = /^\d{4}-W\d{2}$/;
const MAX_ROWS = 500;
const DEFAULT_STATUTE_REF = '19 USC 1313';
const DEFAULT_WINDOW_YEARS = 5;
const EXIT_MODES = ['removal', 'export', 'scrap'] as const;
type ExitMode = (typeof EXIT_MODES)[number];

const SITE_TRANSITIONS: Record<FtzSiteStatus, FtzSiteStatus[]> = {
  active: ['suspended', 'closed'],
  suspended: ['active', 'closed'],
  closed: [],
};

const ADMISSION_TRANSITIONS: Record<FtzAdmissionStatus, FtzAdmissionStatus[]> = {
  admitted: ['in_zone', 'removed', 'exported', 'scrapped'],
  in_zone: ['removed', 'exported', 'scrapped'],
  removed: [],
  exported: [],
  scrapped: [],
};

const CLAIM_TRANSITIONS: Record<DrawbackClaimStatus, DrawbackClaimStatus[]> = {
  draft: ['filed', 'under_review'],
  filed: ['under_review', 'approved', 'denied'],
  under_review: ['approved', 'denied'],
  approved: ['paid'],
  paid: ['liquidated'],
  denied: [],
  liquidated: [],
};

/**
 * Only inbound movements can open an admission; `removal`, `export` and `scrap`
 * are recorded by the exit endpoint against an existing admission so that the
 * inventory balance is never debited by an admission record.
 */
const INBOUND_ENTRY_TYPES = ['admission', 'transfer'] as const;

export interface FtzDrawbackActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Foreign-trade zone and duty-drawback engine: zone sites, admissions and
 * removals across the zone boundary, in-zone inventory balances with
 * weighted-average costs, and CBP drawback claims (19 USC 1313). All reads and
 * writes are scoped to the caller's organisation.
 */
@Injectable()
export class FtzDrawbackService {
  private readonly logger = new Logger(FtzDrawbackService.name);

  constructor(
    @InjectRepository(FtzSite)
    private readonly sites: Repository<FtzSite>,
    @InjectRepository(FtzAdmission)
    private readonly admissions: Repository<FtzAdmission>,
    @InjectRepository(FtzInventory)
    private readonly inventory: Repository<FtzInventory>,
    @InjectRepository(DrawbackClaim)
    private readonly claims: Repository<DrawbackClaim>,
    @InjectRepository(DrawbackLine)
    private readonly lines: Repository<DrawbackLine>,
    @InjectRepository(DrawbackRate)
    private readonly rates: Repository<DrawbackRate>,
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

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`FTZ event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: FtzDrawbackActor,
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
      this.logger.warn(`FTZ audit ${action} failed: ${String(error)}`);
    }
  }

  private requireDateString(value: unknown, field: string): string {
    if (typeof value !== 'string' || !DATE_RE.test(value)) {
      throw new BadRequestException(`${field} must be YYYY-MM-DD`);
    }
    if (!Number.isFinite(new Date(`${value}T00:00:00Z`).getTime())) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return value;
  }

  /** ISO week (YYYY-Www) containing the given date. */
  private toIsoWeek(dateString: string): string {
    const date = new Date(`${dateString}T00:00:00Z`);
    const target = new Date(date.getTime());
    target.setUTCDate(target.getUTCDate() + 3 - ((target.getUTCDay() + 6) % 7));
    const week1 = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
    const weekNumber =
      1 +
      Math.round(
        (target.getTime() - week1.getTime()) / (86_400_000 * 7) -
          (3 - ((week1.getUTCDay() + 6) % 7)) / 7,
      );
    return `${target.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
  }

  private resolveFilingWeek(candidate: unknown, endDate: string): string {
    if (candidate === undefined || candidate === null || candidate === '') {
      return this.toIsoWeek(endDate);
    }
    const raw = requireString(candidate, 'filing_week', { max: 10 });
    if (raw && WEEK_RE.test(raw)) return raw;
    throw new BadRequestException('filing_week must look like 2026-W07');
  }

  private async siteOrFail(org: string, id: string): Promise<FtzSite> {
    requireUuid(id, 'site_id');
    const site = await this.sites.findOne({ where: { id, organization_id: org } });
    if (!site) throw new NotFoundException('FTZ site not found');
    return site;
  }

  private async admissionOrFail(org: string, id: string): Promise<FtzAdmission> {
    requireUuid(id, 'admission_id');
    const row = await this.admissions.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Admission not found');
    return row;
  }

  private async inventoryOrFail(
    org: string,
    siteId: string,
    htsCode: string,
  ): Promise<FtzInventory> {
    const row = await this.inventory.findOne({
      where: { organization_id: org, site_id: siteId, hts_code: htsCode },
    });
    if (!row) throw new NotFoundException('Inventory balance not found');
    return row;
  }

  private async claimOrFail(org: string, id: string): Promise<DrawbackClaim> {
    requireUuid(id, 'claim_id');
    const claim = await this.claims.findOne({ where: { id, organization_id: org } });
    if (!claim) throw new NotFoundException('Drawback claim not found');
    return claim;
  }

  private async lineOrFail(org: string, id: string): Promise<DrawbackLine> {
    requireUuid(id, 'line_id');
    const line = await this.lines.findOne({ where: { id, organization_id: org } });
    if (!line) throw new NotFoundException('Drawback line not found');
    return line;
  }

  private async rateOrFail(org: string, id: string): Promise<DrawbackRate> {
    requireUuid(id, 'rate_id');
    const rate = await this.rates.findOne({ where: { id, organization_id: org } });
    if (!rate) throw new NotFoundException('Drawback rate not found');
    return rate;
  }

  private isEditableClaim(status: DrawbackClaimStatus): boolean {
    return status === 'draft' || status === 'under_review';
  }

  private unitCostOf(inventory: FtzInventory, admission: FtzAdmission): number {
    if (inventory.weighted_average_cost > 0) return Number(inventory.weighted_average_cost);
    const quantity = Number(admission.quantity) || 0;
    if (quantity > 0) return round2(Number(admission.entered_value) / quantity);
    return 0;
  }

  // ---------------------------------------------------------------- summary

  async summary(organizationId: string) {
    const [
      sitesTotal,
      sitesActive,
      inventoryRows,
      siteRows,
      claimRows,
      admittedAgg,
      removedAgg,
      exitAgg,
      invertedAgg,
    ] = await Promise.all([
      this.sites.count({ where: { organization_id: organizationId } }),
      this.sites.count({
        where: { organization_id: organizationId, status: 'active' as FtzSiteStatus },
      }),
      this.inventory.find({
        where: { organization_id: organizationId },
        take: MAX_ROWS,
      }),
      this.sites.find({
        where: { organization_id: organizationId },
        take: MAX_ROWS,
      }),
      this.claims.find({
        where: { organization_id: organizationId },
        take: MAX_ROWS,
      }),
      this.admissions
        .createQueryBuilder('a')
        .select('COALESCE(SUM(a.entered_value), 0)', 'entered')
        .addSelect('COALESCE(SUM(a.quantity), 0)', 'quantity')
        .where('a.organization_id = :organizationId', { organizationId })
        .getRawOne<{ entered: string; quantity: string }>(),
      this.admissions
        .createQueryBuilder('a')
        .select('COALESCE(SUM(a.removed_value), 0)', 'removed')
        .where('a.organization_id = :organizationId', { organizationId })
        .andWhere('a.status = :status', { status: 'removed' })
        .getRawOne<{ removed: string }>(),
      this.inventory
        .createQueryBuilder('i')
        .select('COALESCE(SUM(i.duty_free_exit_savings), 0)', 'savings')
        .where('i.organization_id = :organizationId', { organizationId })
        .getRawOne<{ savings: string }>(),
      this.admissions
        .createQueryBuilder('a')
        .select('COALESCE(SUM(a.inverted_tariff_benefit), 0)', 'benefit')
        .where('a.organization_id = :organizationId', { organizationId })
        .getRawOne<{ benefit: string }>(),
    ]);

    let inventoryValue = 0;
    let dutyDeferred = 0;
    let dutyPaid = 0;
    let reliefRemoval = 0;
    let throughputActual = 0;
    let throughputPlanned = 0;
    for (const row of inventoryRows) {
      inventoryValue = round2(inventoryValue + (Number(row.in_zone_value) || 0));
      dutyDeferred = round2(dutyDeferred + (Number(row.duty_deferred) || 0));
      dutyPaid = round2(dutyPaid + (Number(row.duty_paid) || 0));
      reliefRemoval = round2(reliefRemoval + (Number(row.duty_relief_removal) || 0));
      throughputActual = round2(throughputActual + (Number(row.admitted_value) || 0));
    }
    for (const site of siteRows) {
      throughputPlanned = round2(throughputPlanned + (Number(site.annual_throughput) || 0));
    }

    const statusCounts: Record<string, number> = {};
    for (const status of DRAWBACK_CLAIM_STATUSES) statusCounts[status] = 0;
    let claimedTotal = 0;
    let paidTotal = 0;
    let netTotal = 0;
    let lateFilingRisk = 0;
    for (const claim of claimRows) {
      statusCounts[claim.status] = (statusCounts[claim.status] || 0) + 1;
      claimedTotal = round2(claimedTotal + (Number(claim.claimed_amount) || 0));
      if (claim.status === 'paid' || claim.status === 'liquidated') {
        paidTotal = round2(paidTotal + (Number(claim.claimed_amount) || 0));
        netTotal = round2(netTotal + (Number(claim.net_recovery) || 0));
      } else if (
        claim.filing_deadline &&
        claim.status !== 'denied' &&
        isLateFiling(claim.filing_deadline, null)
      ) {
        lateFilingRisk += 1;
      }
    }
    const exitSavings = round2(Number(exitAgg?.savings) || 0);
    const invertedBenefit = round2(Number(invertedAgg?.benefit) || 0);

    return {
      sites_total: sitesTotal,
      sites_active: sitesActive,
      throughput_actual: throughputActual,
      throughput_planned: throughputPlanned,
      utilization_pct: utilizationPct(throughputActual, throughputPlanned),
      admitted_value: round2(Number(admittedAgg?.entered) || 0),
      admitted_quantity: Number(admittedAgg?.quantity) || 0,
      removed_value: round2(Number(removedAgg?.removed) || 0),
      inventory_value_in_zone: inventoryValue,
      inventory_positions: inventoryRows.length,
      duty_deferred: dutyDeferred,
      duty_paid: dutyPaid,
      savings_removal_relief: reliefRemoval,
      savings_duty_free_exits: exitSavings,
      savings_inverted_tariff: invertedBenefit,
      savings_total: round2(reliefRemoval + exitSavings + invertedBenefit),
      drawback_claimed: claimedTotal,
      drawback_paid: paidTotal,
      drawback_net: netTotal,
      claim_status_counts: statusCounts,
      filings_pending:
        statusCounts.draft + statusCounts.filed + statusCounts.under_review,
      late_filing_risk: lateFilingRisk,
    };
  }
  // ------------------------------------------------------------------ sites

  listSites(org: string, status?: FtzSiteStatus) {
    if (status !== undefined) {
      requireEnum(status, 'status', FTZ_SITE_STATUSES);
    }
    return this.sites.find({
      where: status ? { organization_id: org, status } : { organization_id: org },
      order: { created_at: 'DESC' },
      take: MAX_ROWS,
    });
  }

  getSite(org: string, id: string) {
    return this.siteOrFail(org, id);
  }

  async createSite(actor: FtzDrawbackActor, body: LooseBody) {
    requireFields(body, ['zone_number', 'site_code', 'site_name']);
    const zoneNumber = requireString(body.zone_number, 'zone_number', {
      required: true,
      max: 20,
    })!;
    const siteCode = requireString(body.site_code, 'site_code', {
      required: true,
      max: 40,
    })!;
    const duplicate = await this.sites.findOne({
      where: { organization_id: actor.organization_id, zone_number: zoneNumber },
    });
    if (duplicate) throw new ConflictException('Zone number already registered');
    const codeDuplicate = await this.sites.findOne({
      where: { organization_id: actor.organization_id, site_code: siteCode },
    });
    if (codeDuplicate) throw new ConflictException('Site code already registered');
    const site = await this.sites.save(
      this.sites.create({
        organization_id: actor.organization_id,
        zone_number: zoneNumber,
        site_code: siteCode,
        site_name: requireString(body.site_name, 'site_name', {
          required: true,
          max: 200,
        })!,
        address: requireString(body.address, 'address', { max: 240 }) ?? '',
        activated_date: body.activated_date
          ? this.requireDateString(body.activated_date, 'activated_date')
          : null,
        status: 'active' as FtzSiteStatus,
        bonded_warehouse: requireBoolean(body.bonded_warehouse, false),
        annual_throughput:
          requireNumber(body.annual_throughput, 'annual_throughput', { min: 0 }) ?? 0,
        currency: (
          requireString(body.currency, 'currency', { max: 3 }) ?? 'USD'
        ).toUpperCase(),
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'ftz.site.create', 'fz_site', site.id, {
      zone_number: zoneNumber,
    });
    await this.emit(actor.organization_id, 'ftz.site.created', {
      id: site.id,
      zone_number: zoneNumber,
      site_code: siteCode,
    });
    return site;
  }

  async updateSite(actor: FtzDrawbackActor, id: string, body: LooseBody) {
    const site = await this.siteOrFail(actor.organization_id, id);
    const whitelist = [
      'site_name',
      'address',
      'activated_date',
      'bonded_warehouse',
      'annual_throughput',
      'currency',
      'notes',
    ] as const;
    const patch = pickDefined<FtzSite>(body, whitelist);
    if (patch.activated_date !== undefined && patch.activated_date !== null) {
      patch.activated_date = this.requireDateString(patch.activated_date, 'activated_date');
    }
    if (patch.annual_throughput !== undefined) {
      patch.annual_throughput = requireNumber(patch.annual_throughput, 'annual_throughput', {
        min: 0,
      })!;
    }
    if (patch.currency !== undefined) {
      patch.currency = requireString(patch.currency, 'currency', {
        required: true,
        max: 3,
      })!.toUpperCase();
    }
    if (patch.bonded_warehouse !== undefined) {
      patch.bonded_warehouse = requireBoolean(patch.bonded_warehouse, false);
    }
    Object.assign(site, patch);
    await this.sites.save(site);
    await this.log(actor, 'ftz.site.update', 'fz_site', site.id);
    await this.emit(actor.organization_id, 'ftz.site.updated', { id: site.id });
    return site;
  }

  async transitionSite(actor: FtzDrawbackActor, id: string, body: LooseBody) {
    const site = await this.siteOrFail(actor.organization_id, id);
    const next = requireEnum(body.status, 'status', FTZ_SITE_STATUSES);
    if (next !== site.status && !SITE_TRANSITIONS[site.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move site from ${site.status} to ${next}`,
      );
    }
    if (
      next === 'closed' &&
      (await this.hasOpenInventory(site.id, actor.organization_id))
    ) {
      throw new ConflictException(
        'Merchandise is still in the zone; clear the balance before closing the site',
      );
    }
    site.status = next;
    await this.sites.save(site);
    await this.log(actor, 'ftz.site.status', 'fz_site', site.id, { status: next });
    await this.emit(actor.organization_id, 'ftz.site.status_changed', {
      id: site.id,
      status: next,
    });
    return site;
  }

  private async hasOpenInventory(siteId: string, org: string): Promise<boolean> {
    const row = await this.inventory.findOne({
      where: { organization_id: org, site_id: siteId },
    });
    return !!row && Number(row.in_zone_quantity) > 0;
  }

  // ------------------------------------------------------------- admissions

  listAdmissions(
    org: string,
    filters: {
      siteId?: string;
      status?: FtzAdmissionStatus;
      entryType?: FtzEntryType;
      htsCode?: string;
    } = {},
  ) {
    const query = this.admissions
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId: org });
    if (filters.siteId) {
      optionalUuid(filters.siteId, 'site_id');
      query.andWhere('a.site_id = :siteId', { siteId: filters.siteId });
    }
    if (filters.status !== undefined) {
      const status = requireEnum(filters.status, 'status', FTZ_ADMISSION_STATUSES);
      query.andWhere('a.status = :status', { status });
    }
    if (filters.entryType !== undefined) {
      const entryType = requireEnum(filters.entryType, 'entry_type', FTZ_ENTRY_TYPES);
      query.andWhere('a.entry_type = :entryType', { entryType });
    }
    if (filters.htsCode) {
      query.andWhere('a.hts_code = :htsCode', { htsCode: filters.htsCode });
    }
    return query.orderBy('a.entry_date', 'DESC').take(MAX_ROWS).getMany();
  }

  getAdmission(org: string, id: string) {
    return this.admissionOrFail(org, id);
  }

  /** Admit merchandise into the zone: duty is deferred, the balance grows. */
  async createAdmission(actor: FtzDrawbackActor, body: LooseBody) {
    requireFields(body, ['site_id', 'hts_code', 'quantity', 'unit_value']);
    const site = await this.siteOrFail(actor.organization_id, body.site_id);
    if (site.status !== 'active') {
      throw new BadRequestException(`Site is ${site.status}; admissions are not allowed`);
    }
    const quantity = requireNumber(body.quantity, 'quantity', {
      required: true,
      min: 0,
    })!;
    const unitValue = requireNumber(body.unit_value, 'unit_value', {
      required: true,
      min: 0,
    })!;
    const dutyRate = requireNumber(body.duty_rate_pct, 'duty_rate_pct', {
      min: 0,
      max: 100,
    });
    const enteredValue =
      body.entered_value === undefined || body.entered_value === null
        ? round2(quantity * unitValue)
        : requireNumber(body.entered_value, 'entered_value', { min: 0 })!;
    const entryDate = body.entry_date
      ? this.requireDateString(body.entry_date, 'entry_date')
      : this.today();
    const inventoryStatus = requireEnum(
      body.inventory_status ?? 'nonprivileged_foreign',
      'inventory_status',
      FTZ_INVENTORY_STATUSES,
    );
    const entryType = requireEnum(
      body.entry_type ?? 'admission',
      'entry_type',
      INBOUND_ENTRY_TYPES,
    );
    const admissionNumber = await this.nextNumber(
      this.admissions,
      actor.organization_id,
      'admission_number',
      'ADM',
    );
    const description = requireString(body.hts_description, 'hts_description', {
      max: 240,
    }) ?? '';

    const admission = await this.dataSource.transaction(async (manager) => {
      let balance = await manager.findOne(FtzInventory, {
        where: {
          organization_id: actor.organization_id,
          site_id: site.id,
          hts_code: body.hts_code,
        },
      });
      if (!balance) {
        balance = manager.create(FtzInventory, {
          organization_id: actor.organization_id,
          site_id: site.id,
          hts_code: body.hts_code,
          hts_description: description,
          currency: site.currency,
        });
      }
      const wac = weightedAverageCost({
        existing_quantity: Number(balance.admitted_quantity) || 0,
        existing_value: Number(balance.admitted_value) || 0,
        incoming_quantity: quantity,
        incoming_value: enteredValue,
      });
      const potentialDuty = drawbackAmount(enteredValue, dutyRate ?? 0);
      balance.admitted_quantity = round2((Number(balance.admitted_quantity) || 0) + quantity);
      balance.admitted_value = round2((Number(balance.admitted_value) || 0) + enteredValue);
      balance.in_zone_quantity = round2((Number(balance.in_zone_quantity) || 0) + quantity);
      balance.in_zone_value = round2((Number(balance.in_zone_value) || 0) + enteredValue);
      balance.weighted_average_cost = wac;
      balance.duty_deferred = round2((Number(balance.duty_deferred) || 0) + potentialDuty);
      balance.hts_description = description || balance.hts_description;
      balance.last_admission_date = entryDate;
      if (!balance.currency) balance.currency = site.currency;
      const savedBalance = await manager.save(balance);
      const created = manager.create(FtzAdmission, {
        organization_id: actor.organization_id,
        site_id: site.id,
        admission_number: admissionNumber,
        entry_type: entryType,
        entry_number: requireString(body.entry_number, 'entry_number', { max: 60 }) ?? '',
        entry_date: entryDate,
        hts_code: body.hts_code,
        hts_description: description,
        quantity,
        unit_value: unitValue,
        entered_value: enteredValue,
        duty_rate_pct: dutyRate ?? 0,
        inventory_status: inventoryStatus,
        status: 'admitted' as FtzAdmissionStatus,
        duty_deferred: potentialDuty,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      });
      return manager.save(created).then((row) => ({ row, balance: savedBalance }));
    });

    await this.log(actor, 'ftz.admission.create', 'fz_admission', admission.row.id, {
      site_id: site.id,
      hts_code: body.hts_code,
      quantity,
      duty_deferred: admission.row.duty_deferred,
    });
    await this.emit(actor.organization_id, 'ftz.admission.admitted', {
      id: admission.row.id,
      admission_number: admissionNumber,
      site_id: site.id,
      hts_code: body.hts_code,
      duty_deferred: admission.row.duty_deferred,
    });
    return { admission: admission.row, inventory: admission.balance };
  }

  /** Zone placement confirmed (admitted → in_zone). */
  async confirmAdmission(actor: FtzDrawbackActor, id: string) {
    const row = await this.admissionOrFail(actor.organization_id, id);
    if (!ADMISSION_TRANSITIONS[row.status].includes('in_zone')) {
      throw new BadRequestException(
        `Cannot confirm zone placement for a ${row.status} admission`,
      );
    }
    row.status = 'in_zone';
    await this.admissions.save(row);
    await this.log(actor, 'ftz.admission.in_zone', 'fz_admission', row.id);
    await this.emit(actor.organization_id, 'ftz.admission.in_zone', { id: row.id });
    return row;
  }

  /**
   * Take merchandise out of the zone. `removal` pays duty at the removal rate
   * (the inverted-tariff gap is banked); `export` and `scrap` leave duty-free.
   */
  async exitAdmission(actor: FtzDrawbackActor, id: string, body: LooseBody) {
    const row = await this.admissionOrFail(actor.organization_id, id);
    if (!['admitted', 'in_zone'].includes(row.status)) {
      throw new BadRequestException(
        `Admission is ${row.status}; it already left the zone`,
      );
    }
    const mode = requireEnum(body.mode ?? 'removal', 'mode', EXIT_MODES) as ExitMode;
    const available = round2(Number(row.quantity) - Number(row.removed_quantity));
    const requested =
      body.quantity === undefined || body.quantity === null
        ? null
        : requireNumber(body.quantity, 'quantity', { min: 0 });
    if (requested !== null && requested > available) {
      throw new BadRequestException(
        `Only ${available} unit(s) remain in the zone for this admission`,
      );
    }
    const exitQuantity = requested === null ? available : requested;
    if (exitQuantity <= 0) {
      throw new BadRequestException('Nothing is left to remove from this admission');
    }
    const removalRate = requireNumber(body.duty_rate_pct, 'duty_rate_pct', {
      min: 0,
      max: 100,
    });
    const exitDate = body.exit_date
      ? this.requireDateString(body.exit_date, 'exit_date')
      : this.today();
    const notes = requireString(body.notes, 'notes', { max: 2000 });

    const result = await this.dataSource.transaction(async (manager) => {
      const lockedAdmission = await manager.findOne(FtzAdmission, {
        where: { id: row.id, organization_id: actor.organization_id },
      });
      if (!lockedAdmission) throw new NotFoundException('Admission not found');
      const balance = await manager.findOne(FtzInventory, {
        where: {
          organization_id: actor.organization_id,
          site_id: lockedAdmission.site_id,
          hts_code: lockedAdmission.hts_code,
        },
      });
      if (!balance) throw new ConflictException('No inventory balance for this admission');

      const unitCost = this.unitCostOf(balance, lockedAdmission);
      const exitValue = round2(exitQuantity * unitCost);
      const entryRate = Number(lockedAdmission.duty_rate_pct) || 0;
      const potentialDuty = drawbackAmount(exitValue, entryRate);
      let dutyPaid = 0;
      let dutySaved = potentialDuty;
      let inverted = 0;

      if (mode === 'removal') {
        const applied = removalRate ?? entryRate;
        dutyPaid = drawbackAmount(exitValue, applied);
        dutySaved = round2(Math.max(0, potentialDuty - dutyPaid));
        inverted = invertedTariffBenefit(entryRate, applied, exitValue);
      } else {
        dutyPaid = 0;
        dutySaved = potentialDuty;
      }

      if (mode === 'removal') {
        balance.removed_quantity = round2((Number(balance.removed_quantity) || 0) + exitQuantity);
        balance.removed_value = round2((Number(balance.removed_value) || 0) + exitValue);
        balance.duty_paid = round2((Number(balance.duty_paid) || 0) + dutyPaid);
        balance.duty_relief_removal = round2(
          (Number(balance.duty_relief_removal) || 0) + dutySaved,
        );
      } else if (mode === 'export') {
        balance.exported_quantity = round2((Number(balance.exported_quantity) || 0) + exitQuantity);
        balance.exported_value = round2((Number(balance.exported_value) || 0) + exitValue);
        balance.duty_free_exit_savings = round2(
          (Number(balance.duty_free_exit_savings) || 0) + potentialDuty,
        );
      } else {
        balance.scrapped_quantity = round2((Number(balance.scrapped_quantity) || 0) + exitQuantity);
        balance.scrapped_value = round2((Number(balance.scrapped_value) || 0) + exitValue);
        balance.duty_free_exit_savings = round2(
          (Number(balance.duty_free_exit_savings) || 0) + potentialDuty,
        );
      }
      balance.in_zone_quantity = round2(Math.max(0, (Number(balance.in_zone_quantity) || 0) - exitQuantity));
      balance.in_zone_value = round2(Math.max(0, (Number(balance.in_zone_value) || 0) - exitValue));
      balance.duty_deferred = round2(Math.max(0, (Number(balance.duty_deferred) || 0) - potentialDuty));
      const savedBalance = await manager.save(balance);

      lockedAdmission.removed_quantity = round2(
        (Number(lockedAdmission.removed_quantity) || 0) + exitQuantity,
      );
      lockedAdmission.removed_value = round2(
        (Number(lockedAdmission.removed_value) || 0) + exitValue,
      );
      lockedAdmission.removal_date = exitDate;
      lockedAdmission.removal_duty_rate_pct = mode === 'removal' ? removalRate ?? entryRate : 0;
      lockedAdmission.duty_paid = round2((Number(lockedAdmission.duty_paid) || 0) + dutyPaid);
      lockedAdmission.duty_saved = round2(
        (Number(lockedAdmission.duty_saved) || 0) + dutySaved,
      );
      lockedAdmission.inverted_tariff_benefit = round2(
        (Number(lockedAdmission.inverted_tariff_benefit) || 0) + inverted,
      );
      lockedAdmission.status =
        mode === 'removal' ? 'removed' : mode === 'export' ? 'exported' : 'scrapped';
      if (notes) lockedAdmission.notes = notes;
      const savedAdmission = await manager.save(lockedAdmission);
      return { admission: savedAdmission, balance: savedBalance };
    });

    const topic =
      mode === 'removal'
        ? 'ftz.admission.removed'
        : mode === 'export'
          ? 'ftz.admission.exported'
          : 'ftz.admission.scrapped';
    await this.log(actor, `ftz.admission.${mode}`, 'fz_admission', result.admission.id, {
      mode,
      quantity: exitQuantity,
      value: result.admission.removed_value,
      duty_paid: result.admission.duty_paid,
    });
    await this.emit(actor.organization_id, topic, {
      id: result.admission.id,
      admission_number: result.admission.admission_number,
      mode,
      quantity: exitQuantity,
      value: result.admission.removed_value,
      duty_paid: result.admission.duty_paid,
    });
    return result;
  }

  // -------------------------------------------------------------- inventory

  listInventory(org: string, siteId?: string) {
    if (siteId !== undefined) optionalUuid(siteId, 'site_id');
    return this.inventory.find({
      where: siteId ? { organization_id: org, site_id: siteId } : { organization_id: org },
      order: { hts_code: 'ASC' },
      take: MAX_ROWS,
    });
  }

  async getInventory(org: string, id: string) {
    requireUuid(id, 'inventory_id');
    const row = await this.inventory.findOne({ where: { id, organization_id: org } });
    if (!row) throw new NotFoundException('Inventory balance not found');
    return row;
  }

  /** Aggregate duty relief across every site for dashboards and exports. */
  async dutyTotals(actor: FtzDrawbackActor) {
    const organizationId = actor.organization_id;
    const rows = await this.inventory.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    let dutyDeferred = 0;
    let dutyPaid = 0;
    let removalRelief = 0;
    let exitSavings = 0;
    let inverted = 0;
    const claims = await this.claims.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    const admissionRows = await this.admissions.find({
      where: { organization_id: organizationId },
      take: MAX_ROWS,
    });
    for (const row of rows) {
      dutyDeferred = round2(dutyDeferred + (Number(row.duty_deferred) || 0));
      dutyPaid = round2(dutyPaid + (Number(row.duty_paid) || 0));
      removalRelief = round2(removalRelief + (Number(row.duty_relief_removal) || 0));
      exitSavings = round2(exitSavings + (Number(row.duty_free_exit_savings) || 0));
    }
    for (const admission of admissionRows) {
      inverted = round2(inverted + (Number(admission.inverted_tariff_benefit) || 0));
    }
    let claimed = 0;
    let paid = 0;
    for (const claim of claims) {
      claimed = round2(claimed + (Number(claim.claimed_amount) || 0));
      if (claim.status === 'paid' || claim.status === 'liquidated') {
        paid = round2(paid + (Number(claim.net_recovery) || 0));
      }
    }
    const totals = {
      duty_deferred: dutyDeferred,
      duty_paid: dutyPaid,
      savings_removal_relief: removalRelief,
      savings_duty_free_exits: exitSavings,
      savings_inverted_tariff: inverted,
      savings_total: round2(removalRelief + exitSavings + inverted),
      drawback_claimed: claimed,
      drawback_paid_net: paid,
    };
    await this.log(actor, 'ftz.duty.totals', 'fz_inventory', organizationId);
    return totals;
  }

  // ------------------------------------------------------ drawback claims

  listClaims(
    org: string,
    filters: { status?: DrawbackClaimStatus; claimType?: DrawbackClaimType; lateFiling?: boolean } = {},
  ) {
    const query = this.claims
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org });
    if (filters.status !== undefined) {
      const status = requireEnum(filters.status, 'status', DRAWBACK_CLAIM_STATUSES);
      query.andWhere('c.status = :status', { status });
    }
    if (filters.claimType !== undefined) {
      const claimType = requireEnum(filters.claimType, 'claim_type', DRAWBACK_CLAIM_TYPES);
      query.andWhere('c.claim_type = :claimType', { claimType });
    }
    if (filters.lateFiling !== undefined) {
      query.andWhere('c.late_filing = :lateFiling', { lateFiling: filters.lateFiling });
    }
    return query.orderBy('c.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async getClaim(org: string, id: string) {
    const claim = await this.claimOrFail(org, id);
    const lines = await this.lines.find({
      where: { organization_id: org, claim_id: claim.id },
      order: { export_date: 'DESC' },
      take: MAX_ROWS,
    });
    return { claim, lines, aging: claimAging({ filed_date: claim.filed_date, status: claim.status }) };
  }

  async createClaim(actor: FtzDrawbackActor, body: LooseBody) {
    requireFields(body, ['claim_type', 'claim_period_start', 'claim_period_end']);
    const claimType = requireEnum(body.claim_type, 'claim_type', DRAWBACK_CLAIM_TYPES);
    const periodStart = this.requireDateString(body.claim_period_start, 'claim_period_start');
    const periodEnd = this.requireDateString(body.claim_period_end, 'claim_period_end');
    if (periodEnd < periodStart) {
      throw new BadRequestException('claim_period_end must not precede claim_period_start');
    }
    const importDate = body.import_date
      ? this.requireDateString(body.import_date, 'import_date')
      : periodStart;
    const windowYears =
      requireNumber(body.window_years, 'window_years', { min: 1, max: 15 }) ??
      DEFAULT_WINDOW_YEARS;
    const deadline = filingDeadline(importDate, windowYears);
    const brokerFeePct =
      requireNumber(body.broker_fee_pct, 'broker_fee_pct', { min: 0, max: 100 }) ?? 0;
    const claim = await this.claims.save(
      this.claims.create({
        organization_id: actor.organization_id,
        claim_number: await this.nextNumber(
          this.claims,
          actor.organization_id,
          'claim_number',
          'DRB',
        ),
        claim_type: claimType,
        statute_ref:
          requireString(body.statute_ref, 'statute_ref', { max: 60 }) ?? DEFAULT_STATUTE_REF,
        claim_period_start: periodStart,
        claim_period_end: periodEnd,
        filing_week: this.resolveFilingWeek(body.filing_week, periodEnd),
        import_date: importDate,
        filing_deadline: deadline,
        broker_fee_pct: brokerFeePct,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'ftz.claim.create', 'db_claim', claim.id, {
      claim_type: claimType,
      filing_deadline: deadline,
    });
    await this.emit(actor.organization_id, 'ftz.claim.created', {
      id: claim.id,
      claim_number: claim.claim_number,
    });
    return claim;
  }

  async updateClaim(actor: FtzDrawbackActor, id: string, body: LooseBody) {
    const claim = await this.claimOrFail(actor.organization_id, id);
    if (!this.isEditableClaim(claim.status)) {
      throw new BadRequestException(
        `A ${claim.status} claim cannot be edited; only draft/under_review claims can`,
      );
    }
    const whitelist = [
      'claim_type',
      'statute_ref',
      'claim_period_start',
      'claim_period_end',
      'filing_week',
      'import_date',
      'broker_fee_pct',
      'liquidation_reserve_pct',
      'denied_reason',
      'notes',
    ] as const;
    const patch = pickDefined<DrawbackClaim>(body, whitelist);
    if (patch.claim_type !== undefined) {
      patch.claim_type = requireEnum(patch.claim_type, 'claim_type', DRAWBACK_CLAIM_TYPES);
    }
    if (patch.claim_period_start !== undefined) {
      patch.claim_period_start = this.requireDateString(
        patch.claim_period_start,
        'claim_period_start',
      );
    }
    if (patch.claim_period_end !== undefined) {
      patch.claim_period_end = this.requireDateString(patch.claim_period_end, 'claim_period_end');
    }
    const nextStart = patch.claim_period_start ?? claim.claim_period_start;
    const nextEnd = patch.claim_period_end ?? claim.claim_period_end;
    if (nextEnd < nextStart) {
      throw new BadRequestException('claim_period_end must not precede claim_period_start');
    }
    if (patch.filing_week !== undefined) {
      patch.filing_week = this.resolveFilingWeek(patch.filing_week, nextEnd);
    }
    if (patch.import_date !== undefined && patch.import_date !== null) {
      patch.import_date = this.requireDateString(patch.import_date, 'import_date');
      patch.filing_deadline = filingDeadline(patch.import_date, DEFAULT_WINDOW_YEARS);
    }
    if (patch.broker_fee_pct !== undefined) {
      patch.broker_fee_pct =
        requireNumber(patch.broker_fee_pct, 'broker_fee_pct', { min: 0, max: 100 })!;
    }
    if (patch.liquidation_reserve_pct !== undefined) {
      patch.liquidation_reserve_pct = requireNumber(
        patch.liquidation_reserve_pct,
        'liquidation_reserve_pct',
        { min: 0, max: 100 },
      )!;
    }
    Object.assign(claim, patch);
    const saved = await this.claims.save(claim);
    if (patch.broker_fee_pct !== undefined) await this.recalcTotals(actor, saved.id);
    await this.log(actor, 'ftz.claim.update', 'db_claim', saved.id);
    await this.emit(actor.organization_id, 'ftz.claim.updated', { id: saved.id });
    return saved;
  }

  /** Re-derive the claim totals from its lines after any fee change. */
  private async recalcTotals(actor: FtzDrawbackActor, claimId: string): Promise<DrawbackClaim> {
    const claim = await this.claimOrFail(actor.organization_id, claimId);
    const lines = await this.lines.find({
      where: { organization_id: actor.organization_id, claim_id: claim.id },
      take: MAX_ROWS,
    });
    const claimed = lineTotal(lines);
    const feePct = Number(claim.broker_fee_pct) || 0;
    claim.claimed_amount = claimed;
    claim.broker_fee = drawbackAmount(claimed, feePct);
    claim.net_recovery = netRecoveryAfterFees(claimed, feePct);
    claim.liquidation_reserve_amount = drawbackAmount(
      claimed,
      Number(claim.liquidation_reserve_pct) || 0,
    );
    return this.claims.save(claim);
  }

  /** Submit the claim to CBP; the five-year deadline is evaluated now. */
  async fileClaim(actor: FtzDrawbackActor, id: string) {
    const claim = await this.claimOrFail(actor.organization_id, id);
    if (claim.status !== 'draft') {
      throw new BadRequestException(`Only a draft claim can be filed (this one is ${claim.status})`);
    }
    const lines = await this.lines.find({
      where: { organization_id: actor.organization_id, claim_id: claim.id },
      take: MAX_ROWS,
    });
    if (lines.length === 0) {
      throw new BadRequestException('Add at least one drawback line before filing');
    }
    const updated = await this.recalcTotals(actor, claim.id);
    const filedDate = this.today();
    updated.filed_date = filedDate;
    updated.status = 'filed';
    updated.late_filing = isLateFiling(
      updated.import_date ?? updated.claim_period_start,
      filedDate,
      DEFAULT_WINDOW_YEARS,
    );
    if (updated.filing_deadline && filedDate > updated.filing_deadline) {
      updated.late_filing = true;
    }
    const saved = await this.claims.save(updated);
    await this.log(actor, 'ftz.claim.file', 'db_claim', saved.id, {
      late_filing: saved.late_filing,
      claimed_amount: saved.claimed_amount,
    });
    await this.emit(actor.organization_id, 'ftz.claim.filed', {
      id: saved.id,
      claim_number: saved.claim_number,
      late_filing: saved.late_filing,
    });
    return saved;
  }

  /** Generic status transition for review, approval, denial and liquidation. */
  async transitionClaim(actor: FtzDrawbackActor, id: string, body: LooseBody) {
    const claim = await this.claimOrFail(actor.organization_id, id);
    const next = requireEnum(body.status, 'status', DRAWBACK_CLAIM_STATUSES);
    if (next !== claim.status && !CLAIM_TRANSITIONS[claim.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move claim from ${claim.status} to ${next}`,
      );
    }
    if (next === claim.status) return claim;
    if (next === 'filed' && claim.status === 'draft') {
      return this.fileClaim(actor, claim.id);
    }
    if (next === 'denied') {
      claim.denied_reason =
        requireString(body.denied_reason, 'denied_reason', { max: 240 }) ?? 'Denied by CBP';
    }
    if (next === 'under_review' && !claim.filed_date) claim.filed_date = this.today();
    claim.status = next;
    const saved = await this.claims.save(claim);
    await this.log(actor, 'ftz.claim.status', 'db_claim', saved.id, { status: next });
    await this.emit(actor.organization_id, 'ftz.claim.status_changed', {
      id: saved.id,
      status: next,
    });
    return saved;
  }

  /** Record the CBP refund and bank the net recovery. */
  async markClaimPaid(actor: FtzDrawbackActor, id: string, body: LooseBody = {}) {
    const claim = await this.claimOrFail(actor.organization_id, id);
    if (claim.status !== 'approved') {
      throw new BadRequestException(
        `Only an approved claim can be marked paid (this one is ${claim.status})`,
      );
    }
    const paidDate = body.cbp_paid_date
      ? this.requireDateString(body.cbp_paid_date, 'cbp_paid_date')
      : this.today();
    claim.status = 'paid';
    claim.cbp_paid_date = paidDate;
    const saved = await this.claims.save(claim);
    await this.log(actor, 'ftz.claim.paid', 'db_claim', saved.id, {
      cbp_paid_date: paidDate,
      net_recovery: saved.net_recovery,
    });
    await this.emit(actor.organization_id, 'ftz.claim.paid', {
      id: saved.id,
      claim_number: saved.claim_number,
      net_recovery: saved.net_recovery,
    });
    return saved;
  }

  /** Hold back a slice of the recovery for post-payment liquidation. */
  async setLiquidationReserve(
    actor: FtzDrawbackActor,
    id: string,
    body: LooseBody,
  ) {
    const claim = await this.claimOrFail(actor.organization_id, id);
    const pct = requireNumber(body.liquidation_reserve_pct, 'liquidation_reserve_pct', {
      required: true,
      min: 0,
      max: 100,
    })!;
    claim.liquidation_reserve_pct = pct;
    claim.liquidation_reserve_amount = drawbackAmount(claim.claimed_amount, pct);
    const saved = await this.claims.save(claim);
    await this.log(actor, 'ftz.claim.liquidation_reserve', 'db_claim', saved.id, {
      liquidation_reserve_pct: pct,
    });
    await this.emit(actor.organization_id, 'ftz.claim.liquidation_reserve_set', {
      id: saved.id,
      liquidation_reserve_pct: pct,
    });
    return saved;
  }

  /** Open claims ordered by how soon their statutory deadline arrives. */
  async dueDeadlines(org: string, days?: unknown) {
    const windowDays = parseBoundedInt(days, 180, 1, 1825);
    const asOf = new Date();
    const claims = await this.claims.find({
      where: { organization_id: org },
      order: { filing_deadline: 'ASC' },
      take: MAX_ROWS,
    });
    const rows = claims
      .filter((claim) => !['paid', 'denied', 'liquidated'].includes(claim.status))
      .map((claim) => {
        const deadline = claim.filing_deadline ?? this.today();
        const remaining = Math.floor(
          (new Date(`${deadline}T00:00:00Z`).getTime() - asOf.getTime()) / 86_400_000,
        );
        return {
          claim,
          filing_deadline: deadline,
          days_remaining: remaining,
          within_window: remaining <= windowDays,
          late_filing: claim.late_filing,
        };
      })
      .sort((a, b) => a.days_remaining - b.days_remaining);
    return rows;
  }

  /** Claims that missed, or are within 30 days of missing, their deadline. */
  async lateFilings(org: string) {
    const claims = await this.claims.find({
      where: { organization_id: org },
      order: { filing_deadline: 'ASC' },
      take: MAX_ROWS,
    });
    return claims
      .filter((claim) => !['paid', 'denied', 'liquidated'].includes(claim.status))
      .map((claim) => {
        const deadline = claim.filing_deadline ?? this.today();
        const late = isLateFiling(deadline, null);
        return {
          id: claim.id,
          claim_number: claim.claim_number,
          filing_deadline: deadline,
          late_filing: claim.late_filing || late,
          status: claim.status,
        };
      })
      .filter((row) => row.late_filing);
  }

  /** Inverted-tariff savings captured by removals priced below import rates. */
  async invertedTariffSavings(org: string, asOf?: unknown) {
    const rangeStart = optionalDate(asOf, 'as_of');
    const rows = await this.admissions.find({
      where: { organization_id: org },
      order: { inverted_tariff_benefit: 'DESC' },
      take: MAX_ROWS,
    });
    let total = 0;
    let valueRemoved = 0;
    const detail = rows
      .filter((row) => Number(row.inverted_tariff_benefit) > 0)
      .filter((row) => !rangeStart || row.removal_date >= rangeStart.toISOString().slice(0, 10))
      .map((row) => {
        total = round2(total + (Number(row.inverted_tariff_benefit) || 0));
        valueRemoved = round2(valueRemoved + (Number(row.removed_value) || 0));
        return {
          admission_id: row.id,
          admission_number: row.admission_number,
          hts_code: row.hts_code,
          entry_duty_rate_pct: Number(row.duty_rate_pct) || 0,
          removal_duty_rate_pct: Number(row.removal_duty_rate_pct) || 0,
          removed_value: Number(row.removed_value) || 0,
          inverted_tariff_benefit: Number(row.inverted_tariff_benefit) || 0,
        };
      });
    return {
      as_of: rangeStart ? rangeStart.toISOString().slice(0, 10) : this.today(),
      admissions_with_benefit: detail.length,
      removed_value_total: valueRemoved,
      inverted_tariff_savings_total: total,
      detail,
    };
  }

  // -------------------------------------------------------- drawback lines

  listLines(org: string, claimId?: string) {
    if (claimId !== undefined) optionalUuid(claimId, 'claim_id');
    return this.lines.find({
      where: claimId
        ? { organization_id: org, claim_id: claimId }
        : { organization_id: org },
      order: { export_date: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async addLine(actor: FtzDrawbackActor, claimId: string, body: LooseBody) {
    const claim = await this.claimOrFail(actor.organization_id, claimId);
    if (!this.isEditableClaim(claim.status)) {
      throw new BadRequestException(
        `Lines can only be added while the claim is draft or under_review`,
      );
    }
    requireFields(body, ['export_date', 'export_value', 'hts_code']);
    const exportDate = requireDate(body.export_date, 'export_date')
      .toISOString()
      .slice(0, 10);
    const exportValue = requireNumber(body.export_value, 'export_value', {
      required: true,
      min: 0,
    })!;
    const htsCode = requireString(body.hts_code, 'hts_code', { required: true, max: 20 })!;
    const exportedQuantity =
      requireNumber(body.exported_quantity, 'exported_quantity', { min: 0 }) ?? 0;
    let ratePct = requireNumber(body.drawback_rate_pct, 'drawback_rate_pct', {
      min: 0,
      max: 100,
    });
    if (ratePct === undefined) {
      const applicable = await this.rateFor(actor.organization_id, htsCode, exportDate);
      if (!applicable) {
        throw new BadRequestException(
          'No drawback rate is in force for this HTS code on the export date',
        );
      }
      ratePct = Number(applicable.rate_pct);
    }
    const line = await this.lines.save(
      this.lines.create({
        organization_id: actor.organization_id,
        claim_id: claim.id,
        entry_number: requireString(body.entry_number, 'entry_number', { max: 60 }) ?? '',
        export_date: exportDate,
        hts_code: htsCode,
        hts_description:
          requireString(body.hts_description, 'hts_description', { max: 240 }) ?? '',
        exported_quantity: exportedQuantity,
        export_value: exportValue,
        drawback_rate_pct: ratePct,
        drawback_amount: drawbackAmount(exportValue, ratePct),
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    const updated = await this.recalcTotals(actor, claim.id);
    await this.log(actor, 'ftz.claim.line.create', 'db_line', line.id, {
      claim_id: claim.id,
      drawback_amount: line.drawback_amount,
    });
    await this.emit(actor.organization_id, 'ftz.claim.line_added', {
      id: line.id,
      claim_id: claim.id,
      drawback_amount: line.drawback_amount,
      claimed_amount: updated.claimed_amount,
    });
    return { line, claim: updated };
  }

  async updateLine(actor: FtzDrawbackActor, id: string, body: LooseBody) {
    const line = await this.lineOrFail(actor.organization_id, id);
    const claim = await this.claimOrFail(actor.organization_id, line.claim_id);
    if (!this.isEditableClaim(claim.status)) {
      throw new BadRequestException(
        `A ${claim.status} claim cannot be edited; only draft/under_review claims can`,
      );
    }
    const whitelist = [
      'entry_number',
      'export_date',
      'hts_code',
      'hts_description',
      'exported_quantity',
      'export_value',
      'drawback_rate_pct',
      'notes',
    ] as const;
    const patch = pickDefined<DrawbackLine>(body, whitelist);
    if (patch.export_date !== undefined) {
      patch.export_date = requireDate(patch.export_date, 'export_date')
        .toISOString()
        .slice(0, 10);
    }
    if (patch.export_value !== undefined) {
      patch.export_value = requireNumber(patch.export_value, 'export_value', { min: 0 })!;
    }
    if (patch.drawback_rate_pct !== undefined) {
      patch.drawback_rate_pct = requireNumber(patch.drawback_rate_pct, 'drawback_rate_pct', {
        min: 0,
        max: 100,
      })!;
    }
    if (patch.exported_quantity !== undefined) {
      patch.exported_quantity = requireNumber(
        patch.exported_quantity,
        'exported_quantity',
        { min: 0 },
      )!;
    }
    Object.assign(line, patch);
    line.drawback_amount = drawbackAmount(
      line.export_value,
      line.drawback_rate_pct,
    );
    const saved = await this.lines.save(line);
    const updated = await this.recalcTotals(actor, claim.id);
    await this.log(actor, 'ftz.claim.line.update', 'db_line', saved.id);
    await this.emit(actor.organization_id, 'ftz.claim.line_updated', {
      id: saved.id,
      claim_id: claim.id,
      drawback_amount: saved.drawback_amount,
    });
    return { line: saved, claim: updated };
  }

  async removeLine(actor: FtzDrawbackActor, id: string) {
    const line = await this.lineOrFail(actor.organization_id, id);
    const claim = await this.claimOrFail(actor.organization_id, line.claim_id);
    if (!this.isEditableClaim(claim.status)) {
      throw new BadRequestException(
        `A ${claim.status} claim cannot be edited; only draft/under_review claims can`,
      );
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.remove(line);
      const remaining = await manager.find(DrawbackLine, {
        where: { organization_id: actor.organization_id, claim_id: claim.id },
      });
      const claimed = lineTotal(remaining);
      const feePct = Number(claim.broker_fee_pct) || 0;
      claim.claimed_amount = claimed;
      claim.broker_fee = drawbackAmount(claimed, feePct);
      claim.net_recovery = netRecoveryAfterFees(claimed, feePct);
      await manager.save(claim);
    });
    await this.log(actor, 'ftz.claim.line.delete', 'db_line', id);
    await this.emit(actor.organization_id, 'ftz.claim.line_removed', {
      id,
      claim_id: claim.id,
    });
    return { removed: id, claim_id: claim.id };
  }

  // -------------------------------------------------------- drawback rates

  listRates(org: string, htsCode?: string) {
    return this.rates.find({
      where: htsCode ? { organization_id: org, hts_code: htsCode } : { organization_id: org },
      order: { hts_code: 'ASC', effective_from: 'DESC' },
      take: MAX_ROWS,
    });
  }

  async getRate(org: string, id: string) {
    return this.rateOrFail(org, id);
  }

  /** Row in force for an HTS code on a given date. */
  async rateFor(org: string, htsCode: string, onDate: string): Promise<DrawbackRate | null> {
    return this.rates
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId: org })
      .andWhere('r.hts_code = :htsCode', { htsCode })
      .andWhere('r.effective_from <= :onDate', { onDate })
      .andWhere('(r.effective_to IS NULL OR r.effective_to >= :onDate)', { onDate })
      .andWhere('r.is_active = TRUE')
      .orderBy('r.effective_from', 'DESC')
      .getOne();
  }

  async createRate(actor: FtzDrawbackActor, body: LooseBody) {
    requireFields(body, ['hts_code', 'rate_pct', 'effective_from']);
    const htsCode = requireString(body.hts_code, 'hts_code', { required: true, max: 20 })!;
    const ratePct = requireNumber(body.rate_pct, 'rate_pct', {
      required: true,
      min: 0,
      max: 100,
    })!;
    const effectiveFrom = this.requireDateString(body.effective_from, 'effective_from');
    const effectiveTo = body.effective_to
      ? this.requireDateString(body.effective_to, 'effective_to')
      : null;
    if (effectiveTo && effectiveTo < effectiveFrom) {
      throw new BadRequestException('effective_to must not precede effective_from');
    }
    const source = requireEnum(
      body.source ?? 'column 1 general',
      'source',
      DRAWBACK_RATE_SOURCES,
    );
    const duplicate = await this.rates.findOne({
      where: {
        organization_id: actor.organization_id,
        hts_code: htsCode,
        source,
        effective_from: effectiveFrom,
      },
    });
    if (duplicate) {
      throw new ConflictException('A rate for this HTS code, source and start date exists');
    }
    const rate = await this.rates.save(
      this.rates.create({
        organization_id: actor.organization_id,
        hts_code: htsCode,
        hts_description:
          requireString(body.hts_description, 'hts_description', { max: 240 }) ?? '',
        rate_pct: ratePct,
        effective_from: effectiveFrom,
        effective_to: effectiveTo,
        source,
        is_active: requireBoolean(body.is_active, true),
        notes: requireString(body.notes, 'notes', { max: 240 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'ftz.rate.create', 'db_rate', rate.id, {
      hts_code: htsCode,
      rate_pct: ratePct,
    });
    await this.emit(actor.organization_id, 'ftz.rate.created', {
      id: rate.id,
      hts_code: htsCode,
      rate_pct: ratePct,
    });
    return rate;
  }

  /** Close a rate window as of the supplied date (defaults to today). */
  async closeRate(actor: FtzDrawbackActor, id: string, body: LooseBody = {}) {
    const rate = await this.rateOrFail(actor.organization_id, id);
    if (!rate.is_active) throw new ConflictException('Rate window is already closed');
    const endDate = body.effective_to
      ? this.requireDateString(body.effective_to, 'effective_to')
      : this.today();
    if (endDate < rate.effective_from) {
      throw new BadRequestException('effective_to must not precede effective_from');
    }
    rate.is_active = false;
    rate.effective_to = endDate;
    const saved = await this.rates.save(rate);
    await this.log(actor, 'ftz.rate.close', 'db_rate', saved.id, { effective_to: endDate });
    await this.emit(actor.organization_id, 'ftz.rate.closed', { id: saved.id });
    return saved;
  }
}
