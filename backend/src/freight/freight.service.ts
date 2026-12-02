import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Shipment } from '../shipment/entities/shipment.entity';
import {
  optionalDate,
  optionalUuid,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { FREIGHT_BOOKING_STATUSES, FREIGHT_BOOKING_TRANSITIONS, FreightBooking, FreightBookingStatus } from './entities/freight-booking.entity';
import { FREIGHT_INVOICE_STATUSES, FreightInvoice, FreightInvoiceStatus } from './entities/freight-invoice.entity';
import { FreightCarrier } from './entities/freight-carrier.entity';
import { FreightRate } from './entities/freight-rate.entity';
import { FREIGHT_MODES, FREIGHT_RATE_BASES, FREIGHT_SERVICE_LEVELS, FREIGHT_SURCHARGE_TYPES, FreightLane, FreightMode, FreightRateBasis, FreightServiceLevel, FreightSurchargeType } from './entities/freight-lane.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** GST slab applied to every freight quote. */
const DEFAULT_TAX_RATE = 18;
/** Transit risk cover charged on the declared value. */
const RISK_SURCHARGE_PCT = 0.2;
/** Industry volumetric divisor (1 cbm ~ 200 kg billable). */
const VOLUMETRIC_DIVISOR = 5000;
/** Variance under this amount is treated as a matching invoice. */
const MATCH_TOLERANCE = 1;

export interface QuoteContext {
  origin: string;
  destination: string;
  actual_weight_kg: number;
  volumetric_weight_kg: number;
  chargeable_weight_kg: number;
  volume_cbm: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  pieces: number;
  declared_value: number;
  mode?: FreightMode;
  service_level?: FreightServiceLevel;
}

export interface LaneQuote {
  lane_id: string;
  carrier_name: string;
  carrier_code: string | null;
  mode: FreightMode;
  service_level: FreightServiceLevel;
  transit_days: number;
  rate_basis: FreightRateBasis;
  rate: number;
  min_charge: number;
  fuel_surcharge_pct: number;
  distance_km: number;
  chargeable_weight_kg: number;
  freight_cost: number;
  fuel_surcharge: number;
  risk_surcharge: number;
  tax_rate: number;
  tax_amount: number;
  total_cost: number;
  rate_source: 'direct' | 'reverse_lane';
  is_recommended: boolean;
}

export interface LaneFilters {
  mode?: string;
  active?: boolean | string;
  q?: string;
}

export interface BookingFilters {
  status?: string;
  mode?: string;
  carrier?: string;
  q?: string;
}

export interface SpendReportFilters {
  months?: number;
}

function normalizePlace(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Case-insensitive bidirectional place match: a query for "Chennai" matches a
 * rate card written as "Chennai Port" and vice versa.
 */
function placeMatches(a: unknown, b: unknown): boolean {
  const left = normalizePlace(a);
  const right = normalizePlace(b);
  if (!left || !right) return false;
  return left.includes(right) || right.includes(left);
}

function toDateString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function toMonthKey(value: Date | string | null | undefined): string {
  const date = value instanceof Date ? value : new Date(value ?? '');
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

@Injectable()
export class FreightService {
  private readonly logger = new Logger(FreightService.name);
  private readonly laneRepo: Repository<FreightLane>;
  private readonly carrierRepo?: Repository<FreightCarrier>;
  private readonly rateRepo?: Repository<FreightRate>;
  private readonly bookingRepo: Repository<FreightBooking>;
  private readonly invoiceRepo: Repository<FreightInvoice>;
  private readonly dataSource: DataSource;
  private readonly auditService: AuditService;
  private readonly webhooks?: WebhooksService;

  constructor(
    @InjectRepository(FreightLane)
    laneRepo: Repository<FreightLane>,
    @InjectRepository(FreightCarrier)
    carrierRepoOrBookingRepo: Repository<FreightCarrier> | Repository<FreightBooking>,
    @InjectRepository(FreightRate)
    rateRepoOrInvoiceRepo: Repository<FreightRate> | Repository<FreightInvoice>,
    @InjectRepository(FreightBooking)
    bookingRepoOrDataSource: Repository<FreightBooking> | DataSource,
    @InjectRepository(FreightInvoice)
    invoiceRepoOrAudit: Repository<FreightInvoice> | AuditService,
    @Inject(DataSource)
    dataSourceOrWebhooks?: DataSource | WebhooksService,
    auditService?: AuditService,
    @Optional() webhooks?: WebhooksService,
  ) {
    if (bookingRepoOrDataSource && typeof (bookingRepoOrDataSource as any).transaction === 'function') {
      // Legacy 5-6 arg signature: (laneRepo, bookingRepo, invoiceRepo, dataSource, audit, webhooks)
      this.laneRepo = laneRepo;
      this.bookingRepo = carrierRepoOrBookingRepo as unknown as Repository<FreightBooking>;
      this.invoiceRepo = rateRepoOrInvoiceRepo as unknown as Repository<FreightInvoice>;
      this.dataSource = bookingRepoOrDataSource as DataSource;
      this.auditService = invoiceRepoOrAudit as AuditService;
      this.webhooks = dataSourceOrWebhooks as WebhooksService | undefined;
    } else {
      this.laneRepo = laneRepo;
      this.carrierRepo = carrierRepoOrBookingRepo as Repository<FreightCarrier>;
      this.rateRepo = rateRepoOrInvoiceRepo as Repository<FreightRate>;
      this.bookingRepo = bookingRepoOrDataSource as Repository<FreightBooking>;
      this.invoiceRepo = invoiceRepoOrAudit as Repository<FreightInvoice>;
      this.dataSource = dataSourceOrWebhooks as DataSource;
      this.auditService = auditService!;
      this.webhooks = webhooks;
    }
  }

  /**
   * Read-only access to the `shipment` module's table so a booking can be
   * linked to an existing delivery record. Freight never writes there.
   */
  private shipmentLookup(): Repository<Shipment> | null {
    try {
      return this.dataSource.getRepository(Shipment);
    } catch (err) {
      this.logger.warn(
        `Shipment repository unavailable for booking validation: ${err instanceof Error ? err.message : err}`,
      );
      return null;
    }
  }

  // ============================================================
  // Summary
  // ============================================================

  async getSummary(orgId: string) {
    const [lanes, bookings, invoices] = await Promise.all([
      this.laneRepo.find({ where: { organization_id: orgId } }),
      this.bookingRepo.find({ where: { organization_id: orgId } }),
      this.invoiceRepo.find({ where: { organization_id: orgId } }),
    ]);

    const billable = bookings.filter((b) => b.status !== 'cancelled');
    const totalSpend = round2(
      billable.reduce((sum, b) => sum + Number(b.total_cost || 0), 0),
    );

    const byMode = new Map<string, { mode: string; spend: number; bookings: number }>();
    const byCarrier = new Map<
      string,
      { carrier_name: string; spend: number; bookings: number; cost_total: number }
    >();
    for (const booking of billable) {
      const mode = String(booking.mode || 'road');
      const modeRow = byMode.get(mode) || { mode, spend: 0, bookings: 0 };
      modeRow.spend = round2(modeRow.spend + Number(booking.total_cost || 0));
      modeRow.bookings += 1;
      byMode.set(mode, modeRow);

      const carrier = booking.carrier_name || 'Unspecified carrier';
      const carrierRow = byCarrier.get(carrier) || {
        carrier_name: carrier,
        spend: 0,
        bookings: 0,
        cost_total: 0,
      };
      carrierRow.spend = round2(carrierRow.spend + Number(booking.total_cost || 0));
      carrierRow.bookings += 1;
      carrierRow.cost_total += Number(booking.total_cost || 0);
      byCarrier.set(carrier, carrierRow);
    }

    const carrierRows = Array.from(byCarrier.values())
      .map((row) => ({
        carrier_name: row.carrier_name,
        spend: row.spend,
        bookings: row.bookings,
        avg_cost: row.bookings ? round2(row.cost_total / row.bookings) : 0,
      }))
      .sort((a, b) => b.spend - a.spend || a.carrier_name.localeCompare(b.carrier_name));

    const cheapest = carrierRows.length ? carrierRows[carrierRows.length - 1] : null;
    const highest = carrierRows.length ? carrierRows[0] : null;

    const now = new Date();
    const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const previousStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
    );

    const periodSpend = (from: Date, to: Date): number =>
      round2(
        billable
          .filter((b) => {
            const createdAt = new Date(b.created_at);
            return createdAt >= from && createdAt < to;
          })
          .reduce((sum, b) => sum + Number(b.total_cost || 0), 0),
      );

    const currentPeriodSpend = periodSpend(periodStart, new Date());
    const previousPeriodSpend = periodSpend(previousStart, periodStart);
    const periodChangePct = previousPeriodSpend
      ? round2(((currentPeriodSpend - previousPeriodSpend) / previousPeriodSpend) * 100)
      : currentPeriodSpend
        ? 100
        : 0;

    const actualTransitDays = bookings
      .filter((b) => b.status === 'delivered' && b.delivered_at && b.booking_date)
      .map(
        (b) =>
          (new Date(b.delivered_at as Date).getTime() -
            new Date(`${b.booking_date}T00:00:00.000Z`).getTime()) /
          86400000,
      );
    const laneTransitDays = lanes
      .filter((l) => l.is_active)
      .map((l) => Number(l.transit_days || 0));

    const openVariance = invoices.filter(
      (i) => i.status === 'variance' || i.status === 'disputed',
    );

    return {
      total_bookings: bookings.length,
      billable_bookings: billable.length,
      cancelled_bookings: bookings.length - billable.length,
      total_freight_spend: totalSpend,
      spend_by_mode: Array.from(byMode.values())
        .sort((a, b) => b.spend - a.spend)
        .map((row) => ({
          ...row,
          share_pct: totalSpend ? round2((row.spend / totalSpend) * 100) : 0,
        })),
      spend_by_carrier: carrierRows,
      current_period: {
        label: `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`,
        spend: currentPeriodSpend,
      },
      previous_period: {
        label: `${previousStart.getUTCFullYear()}-${String(
          previousStart.getUTCMonth() + 1,
        ).padStart(2, '0')}`,
        spend: previousPeriodSpend,
      },
      period_change_pct: periodChangePct,
      avg_transit_days: Number(
        average(actualTransitDays.length ? actualTransitDays : laneTransitDays).toFixed(1),
      ),
      avg_transit_days_source: actualTransitDays.length
        ? 'actual_deliveries'
        : laneTransitDays.length
          ? 'rate_cards'
          : 'none',
      open_invoice_variance: {
        count: openVariance.length,
        value: round2(openVariance.reduce((sum, i) => sum + Number(i.variance || 0), 0)),
      },
      unreconciled_invoices: invoices.filter((i) => i.status === 'unreconciled').length,
      cheapest_carrier: cheapest,
      highest_carrier: highest,
    };
  }

  // ============================================================
  // Lane rate cards
  // ============================================================

  async listLanes(orgId: string, filters: LaneFilters = {}) {
    const qb = this.laneRepo
      .createQueryBuilder('l')
      .where('l.organization_id = :orgId', { orgId });

    if (filters.mode && FREIGHT_MODES.includes(filters.mode as FreightMode)) {
      qb.andWhere('l.mode = :mode', { mode: filters.mode });
    }
    if (filters.active !== undefined && filters.active !== null && filters.active !== '') {
      const isActive =
        filters.active === true ||
        filters.active === 'true' ||
        filters.active === 'active';
      qb.andWhere('l.is_active = :isActive', { isActive });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(l.origin) LIKE :term OR LOWER(l.destination) LIKE :term OR LOWER(l.carrier_name) LIKE :term OR LOWER(l.carrier_code) LIKE :term)',
        { term },
      );
    }

    return qb
      .orderBy('l.origin', 'ASC')
      .addOrderBy('l.destination', 'ASC')
      .addOrderBy('l.carrier_name', 'ASC')
      .getMany();
  }

  async createLane(actor: any, body: Record<string, any>): Promise<FreightLane> {
    const orgId = actor.organization_id;
    requireFields(body, ['origin', 'destination', 'carrier_name', 'rate']);

    const lane = this.laneRepo.create({
      organization_id: orgId,
      origin: requireString(body.origin, 'origin', { required: true, min: 2, max: 200 }),
      destination: requireString(body.destination, 'destination', {
        required: true,
        min: 2,
        max: 200,
      }),
      origin_state: requireString(body.origin_state, 'origin_state', { max: 80 }) || null,
      destination_state:
        requireString(body.destination_state, 'destination_state', { max: 80 }) || null,
      distance_km: this.validateDistanceKm(body.distance_km),
      mode: this.validateMode(body.mode),
      carrier_name: requireString(body.carrier_name, 'carrier_name', {
        required: true,
        min: 2,
        max: 200,
      }),
      carrier_code: requireString(body.carrier_code, 'carrier_code', { max: 40 }) || null,
      service_level: this.validateServiceLevel(body.service_level),
      rate_basis: this.validateRateBasis(body.rate_basis),
      rate: this.validateRate(body.rate),
      min_charge: this.validateMinCharge(body.min_charge),
      fuel_surcharge_pct: this.validateFuelPct(body.fuel_surcharge_pct),
      surcharge_type: this.validateSurchargeType(body.surcharge_type),
      transit_days: this.validateTransitDays(body.transit_days),
      is_active: body.is_active === false ? false : true,
      notes: requireString(body.notes, 'notes', { max: 2000 }) || null,
    });

    const saved = await this.laneRepo.save(lane);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.lane_create',
      resource_type: 'freight_lane',
      resource_id: saved.id,
      metadata: {
        origin: saved.origin,
        destination: saved.destination,
        carrier_name: saved.carrier_name,
        mode: saved.mode,
        service_level: saved.service_level,
        rate_basis: saved.rate_basis,
      },
    });
    return saved;
  }

  async updateLane(
    actor: any,
    id: string,
    body: Record<string, any>,
  ): Promise<FreightLane> {
    const orgId = actor.organization_id;
    const lane = await this.laneRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!lane) throw new NotFoundException('Freight lane rate card not found');

    const updates = pickDefined<FreightLane>(body, [
      'origin',
      'destination',
      'origin_state',
      'destination_state',
      'distance_km',
      'mode',
      'carrier_name',
      'carrier_code',
      'service_level',
      'rate_basis',
      'rate',
      'min_charge',
      'fuel_surcharge_pct',
      'surcharge_type',
      'transit_days',
      'is_active',
      'notes',
    ]) as Record<string, any>;

    if (updates.origin !== undefined) {
      lane.origin = requireString(updates.origin, 'origin', {
        required: true,
        min: 2,
        max: 200,
      });
    }
    if (updates.destination !== undefined) {
      lane.destination = requireString(updates.destination, 'destination', {
        required: true,
        min: 2,
        max: 200,
      });
    }
    if (updates.origin_state !== undefined) {
      lane.origin_state =
        requireString(updates.origin_state, 'origin_state', { max: 80 }) || null;
    }
    if (updates.destination_state !== undefined) {
      lane.destination_state =
        requireString(updates.destination_state, 'destination_state', { max: 80 }) || null;
    }
    if (updates.distance_km !== undefined) {
      lane.distance_km = this.validateDistanceKm(updates.distance_km);
    }
    if (updates.mode !== undefined) {
      lane.mode = this.validateMode(updates.mode);
    }
    if (updates.carrier_name !== undefined) {
      lane.carrier_name = requireString(updates.carrier_name, 'carrier_name', {
        required: true,
        min: 2,
        max: 200,
      });
    }
    if (updates.carrier_code !== undefined) {
      lane.carrier_code =
        requireString(updates.carrier_code, 'carrier_code', { max: 40 }) || null;
    }
    if (updates.service_level !== undefined) {
      lane.service_level = this.validateServiceLevel(updates.service_level);
    }
    if (updates.rate_basis !== undefined) {
      lane.rate_basis = this.validateRateBasis(updates.rate_basis);
    }
    if (updates.rate !== undefined) {
      lane.rate = this.validateRate(updates.rate);
    }
    if (updates.min_charge !== undefined) {
      lane.min_charge = this.validateMinCharge(updates.min_charge);
    }
    if (updates.fuel_surcharge_pct !== undefined) {
      lane.fuel_surcharge_pct = this.validateFuelPct(updates.fuel_surcharge_pct);
    }
    if (updates.surcharge_type !== undefined) {
      lane.surcharge_type = this.validateSurchargeType(updates.surcharge_type);
    }
    if (updates.transit_days !== undefined) {
      lane.transit_days = this.validateTransitDays(updates.transit_days);
    }
    if (updates.is_active !== undefined) {
      lane.is_active = Boolean(updates.is_active);
    }
    if (updates.notes !== undefined) {
      lane.notes = requireString(updates.notes, 'notes', { max: 2000 }) || null;
    }

    lane.version = Number(lane.version || 1) + 1;
    const saved = await this.laneRepo.save(lane);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.lane_update',
      resource_type: 'freight_lane',
      resource_id: saved.id,
      metadata: {
        updated_fields: Object.keys(updates),
        version: saved.version,
      },
    });
    return saved;
  }

  async deactivateLane(actor: any, id: string): Promise<FreightLane> {
    const orgId = actor.organization_id;
    const lane = await this.laneRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!lane) throw new NotFoundException('Freight lane rate card not found');
    if (!lane.is_active) {
      throw new ConflictException('Lane rate card is already inactive');
    }
    lane.is_active = false;
    lane.version = Number(lane.version || 1) + 1;
    const saved = await this.laneRepo.save(lane);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.lane_deactivate',
      resource_type: 'freight_lane',
      resource_id: saved.id,
      metadata: {
        carrier_name: saved.carrier_name,
        origin: saved.origin,
        destination: saved.destination,
      },
    });
    return saved;
  }

  // ============================================================
  // Multi-carrier rating
  // ============================================================

  async quoteFreight(orgId: string, body: Record<string, any>) {
    requireFields(body, ['origin', 'destination', 'actual_weight_kg']);
    const context = this.buildContext(body);
    const { lanes, rate_source } = await this.matchLanes(orgId, context);

    const quotes: LaneQuote[] = lanes
      .map((lane) => this.rateLane(lane, context, rate_source))
      .sort(
        (a, b) =>
          a.total_cost - b.total_cost || a.transit_days - b.transit_days,
      )
      .map((quote, index) => ({ ...quote, is_recommended: index === 0 }));

    return {
      quotes,
      summary: {
        origin: context.origin,
        destination: context.destination,
        mode: context.mode || null,
        pieces: context.pieces,
        actual_weight_kg: round2(context.actual_weight_kg),
        volumetric_weight_kg: round2(context.volumetric_weight_kg),
        chargeable_weight_kg: round2(context.chargeable_weight_kg),
        volume_cbm: round2(context.volume_cbm),
        declared_value: round2(context.declared_value),
        tax_rate: DEFAULT_TAX_RATE,
        quote_count: quotes.length,
        recommended_carrier: quotes.length ? quotes[0].carrier_name : null,
        lowest_total_cost: quotes.length ? quotes[0].total_cost : null,
        rate_source,
      },
    };
  }

  private buildContext(body: Record<string, any>): QuoteContext {
    const origin = requireString(body.origin, 'origin', {
      required: true,
      min: 2,
      max: 200,
    });
    const destination = requireString(body.destination, 'destination', {
      required: true,
      min: 2,
      max: 200,
    });
    const actualWeightKg = requireNumber(body.actual_weight_kg, 'actual_weight_kg', {
      min: 0,
      max: 10_000_000,
      required: true,
    })!;
    const lengthCm = requireNumber(body.length_cm ?? 0, 'length_cm', { min: 0, max: 5000 }) ?? 0;
    const widthCm = requireNumber(body.width_cm ?? 0, 'width_cm', { min: 0, max: 5000 }) ?? 0;
    const heightCm = requireNumber(body.height_cm ?? 0, 'height_cm', { min: 0, max: 5000 }) ?? 0;
    const pieces = Math.max(
      1,
      Math.round(requireNumber(body.pieces ?? 1, 'pieces', { min: 1, max: 100000 }) ?? 1),
    );
    const declaredValue =
      requireNumber(body.declared_value ?? 0, 'declared_value', {
        min: 0,
        max: 1_000_000_000,
      }) ?? 0;

    const hasDimensions = lengthCm > 0 && widthCm > 0 && heightCm > 0;
    const volumetricPerPiece = hasDimensions
      ? (lengthCm * widthCm * heightCm) / VOLUMETRIC_DIVISOR
      : 0;
    const volumetricWeightKg = volumetricPerPiece * pieces;
    const volumeCbm = hasDimensions
      ? ((lengthCm * widthCm * heightCm) / 1_000_000) * pieces
      : 0;

    return {
      origin,
      destination,
      actual_weight_kg: actualWeightKg,
      volumetric_weight_kg: volumetricWeightKg,
      chargeable_weight_kg: Math.max(actualWeightKg, volumetricWeightKg),
      volume_cbm: volumeCbm,
      length_cm: lengthCm,
      width_cm: widthCm,
      height_cm: heightCm,
      pieces,
      declared_value: declaredValue,
      mode:
        body.mode && FREIGHT_MODES.includes(body.mode)
          ? (body.mode as FreightMode)
          : undefined,
      service_level:
        body.service_level && FREIGHT_SERVICE_LEVELS.includes(body.service_level)
          ? (body.service_level as FreightServiceLevel)
          : undefined,
    };
  }

  private async matchLanes(
    orgId: string,
    context: QuoteContext,
  ): Promise<{ lanes: FreightLane[]; rate_source: 'direct' | 'reverse_lane' }> {
    const lanes = await this.laneRepo
      .createQueryBuilder('l')
      .where('l.organization_id = :orgId', { orgId })
      .andWhere('l.is_active = :isActive', { is_active: true })
      .orderBy('l.carrier_name', 'ASC')
      .getMany();

    const direct = lanes.filter(
      (l) =>
        placeMatches(l.origin, context.origin) &&
        placeMatches(l.destination, context.destination),
    );
    const reverse = lanes.filter(
      (l) =>
        placeMatches(l.destination, context.origin) &&
        placeMatches(l.origin, context.destination),
    );

    let pool = direct;
    let rate_source: 'direct' | 'reverse_lane' = 'direct';
    if (!pool.length) {
      pool = reverse;
      rate_source = 'reverse_lane';
    }
    if (!pool.length) return { lanes: [], rate_source };

    if (context.mode) {
      const modeFiltered = pool.filter((l) => l.mode === context.mode);
      if (modeFiltered.length) pool = modeFiltered;
    }

    return { lanes: pool, rate_source };
  }

  private rateLane(
    lane: FreightLane,
    context: QuoteContext,
    rate_source: 'direct' | 'reverse_lane',
  ): LaneQuote {
    const rate = Number(lane.rate || 0);
    let freightCost: number;
    switch (lane.rate_basis) {
      case 'per_cwt':
        freightCost = (context.chargeable_weight_kg / 100) * rate;
        break;
      case 'per_cbm':
        freightCost = context.volume_cbm * rate;
        break;
      case 'per_km':
        freightCost = Number(lane.distance_km || 0) * rate;
        break;
      case 'flat':
        freightCost = rate;
        break;
      case 'per_kg':
      default:
        freightCost = context.chargeable_weight_kg * rate;
        break;
    }

    const minCharge = Number(lane.min_charge || 0);
    if (minCharge > 0 && freightCost < minCharge) {
      freightCost = minCharge;
    }

    const fuelSurcharge = freightCost * (Number(lane.fuel_surcharge_pct || 0) / 100);
    const riskSurcharge = (context.declared_value * RISK_SURCHARGE_PCT) / 100;
    const taxableAmount = freightCost + fuelSurcharge + riskSurcharge;
    const taxAmount = (taxableAmount * DEFAULT_TAX_RATE) / 100;

    return {
      lane_id: lane.id,
      carrier_name: lane.carrier_name,
      carrier_code: lane.carrier_code || null,
      mode: lane.mode,
      service_level: lane.service_level,
      transit_days: Math.max(0, Math.round(Number(lane.transit_days || 0))),
      rate_basis: lane.rate_basis,
      rate: round2(rate),
      min_charge: round2(minCharge),
      fuel_surcharge_pct: round2(Number(lane.fuel_surcharge_pct || 0)),
      distance_km: Math.max(0, Math.round(Number(lane.distance_km || 0))),
      chargeable_weight_kg: round2(context.chargeable_weight_kg),
      freight_cost: round2(freightCost),
      fuel_surcharge: round2(fuelSurcharge),
      risk_surcharge: round2(riskSurcharge),
      tax_rate: DEFAULT_TAX_RATE,
      tax_amount: round2(taxAmount),
      total_cost: round2(taxableAmount + taxAmount),
      rate_source,
      is_recommended: false,
    };
  }

  // ============================================================
  // Bookings
  // ============================================================

  async createBooking(actor: any, body: Record<string, any>): Promise<FreightBooking> {
    const orgId = actor.organization_id;
    optionalUuid(body.lane_id, 'lane_id');
    optionalUuid(body.shipment_id, 'shipment_id');

    let lane: FreightLane;
    let rate_source: 'direct' | 'reverse_lane' = 'direct';

    if (body.lane_id) {
      const existing = await this.laneRepo.findOne({
        where: { id: body.lane_id, organization_id: orgId },
      });
      if (!existing) throw new NotFoundException('Freight lane rate card not found');
      if (!existing.is_active) {
        throw new ConflictException('Lane rate card is inactive and cannot be booked');
      }
      lane = existing;
    } else {
      requireFields(body, ['origin', 'destination', 'actual_weight_kg']);
      const context = this.buildContext(body);
      const match = await this.matchLanes(orgId, context);
      if (!match.lanes.length) {
        throw new BadRequestException(
          `No active lane rate card is rated for ${context.origin} → ${context.destination}`,
        );
      }
      lane = match.lanes
        .map((candidate) => ({
          candidate,
          total: this.rateLane(candidate, context, match.rate_source).total_cost,
        }))
        .sort((a, b) => a.total - b.total)[0].candidate;
      rate_source = match.rate_source;
    }

    const context = this.buildContext({
      ...body,
      origin: lane.origin,
      destination: lane.destination,
    });
    const breakdown = this.rateLane(lane, context, rate_source);

    const bookingDate = optionalDate(body.booking_date, 'booking_date') || new Date();
    const expectedDelivery = new Date(
      bookingDate.getTime() + Math.max(0, breakdown.transit_days) * 86400000,
    );

    const committed = await this.dataSource.transaction(async (manager) => {
      if (body.shipment_id) {
        const shipmentRepo = this.shipmentLookup();
        const shipment = shipmentRepo
          ? await shipmentRepo.findOne({
              where: { id: body.shipment_id, organization_id: orgId },
            })
          : null;
        if (!shipment) {
          throw new NotFoundException('Shipment not found for this organisation');
        }
      }

      const bookingRepo = manager.getRepository(FreightBooking);
      const bookingNumber = await this.generateBookingNumber(orgId, bookingRepo);

      return bookingRepo.save(
        bookingRepo.create({
          organization_id: orgId,
          booking_number: bookingNumber,
          lane_id: lane.id,
          shipment_id: body.shipment_id || null,
          origin: lane.origin,
          destination: lane.destination,
          mode: lane.mode,
          carrier_name: lane.carrier_name,
          service_level: lane.service_level,
          actual_weight_kg: round2(context.actual_weight_kg),
          chargeable_weight_kg: breakdown.chargeable_weight_kg,
          length_cm: context.length_cm,
          width_cm: context.width_cm,
          height_cm: context.height_cm,
          pieces: context.pieces,
          volumetric_weight_kg: round2(context.volumetric_weight_kg),
          declared_value: round2(context.declared_value),
          freight_cost: breakdown.freight_cost,
          fuel_surcharge: breakdown.fuel_surcharge,
          tax_rate: breakdown.tax_rate,
          tax_amount: breakdown.tax_amount,
          total_cost: breakdown.total_cost,
          status: 'booked',
          vehicle_number:
            requireString(body.vehicle_number, 'vehicle_number', { max: 40 }) || null,
          lr_number: requireString(body.lr_number, 'lr_number', { max: 80 }) || null,
          booking_date: toDateString(bookingDate),
          expected_delivery: toDateString(expectedDelivery),
          notes: requireString(body.notes, 'notes', { max: 2000 }) || null,
          created_by: actor.id || null,
        }),
      );
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.booking_created',
      resource_type: 'freight_booking',
      resource_id: committed.id,
      metadata: {
        booking_number: committed.booking_number,
        lane_id: committed.lane_id,
        carrier_name: committed.carrier_name,
        origin: committed.origin,
        destination: committed.destination,
        total_cost: committed.total_cost,
        expected_delivery: committed.expected_delivery,
        shipment_id: committed.shipment_id,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'freight.booking_created', {
      booking_id: committed.id,
      booking_number: committed.booking_number,
      lane_id: committed.lane_id,
      shipment_id: committed.shipment_id,
      carrier_name: committed.carrier_name,
      origin: committed.origin,
      destination: committed.destination,
      total_cost: committed.total_cost,
      expected_delivery: committed.expected_delivery,
    });

    return committed;
  }

  async listBookings(orgId: string, filters: BookingFilters = {}) {
    const qb = this.bookingRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { orgId });

    if (
      filters.status &&
      FREIGHT_BOOKING_STATUSES.includes(filters.status as FreightBookingStatus)
    ) {
      qb.andWhere('b.status = :status', { status: filters.status });
    }
    if (filters.mode && FREIGHT_MODES.includes(filters.mode as FreightMode)) {
      qb.andWhere('b.mode = :mode', { mode: filters.mode });
    }
    if (filters.carrier?.trim()) {
      qb.andWhere('LOWER(b.carrier_name) = :carrier', {
        carrier: filters.carrier.trim().toLowerCase(),
      });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(b.booking_number) LIKE :term OR LOWER(b.carrier_name) LIKE :term OR LOWER(b.origin) LIKE :term OR LOWER(b.destination) LIKE :term OR LOWER(b.lr_number) LIKE :term OR LOWER(b.vehicle_number) LIKE :term)',
        { term },
      );
    }

    return qb.orderBy('b.created_at', 'DESC').take(200).getMany();
  }

  async updateBookingStatus(
    actor: any,
    id: string,
    body: Record<string, any>,
  ): Promise<FreightBooking> {
    const orgId = actor.organization_id;
    const booking = await this.bookingRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!booking) throw new NotFoundException('Freight booking not found');

    const status = requireEnum(body.status, 'status', FREIGHT_BOOKING_STATUSES);
    const previousStatus = booking.status;
    if (status !== previousStatus) {
      const allowed = FREIGHT_BOOKING_TRANSITIONS[previousStatus] || [];
      if (!allowed.includes(status)) {
        throw new ConflictException(
          `Cannot transition freight booking from ${previousStatus} to ${status}`,
        );
      }
    }

    if (body.lr_number !== undefined) {
      booking.lr_number =
        requireString(body.lr_number, 'lr_number', { max: 80 }) || null;
    }
    if (body.vehicle_number !== undefined) {
      booking.vehicle_number =
        requireString(body.vehicle_number, 'vehicle_number', { max: 40 }) || null;
    }
    if (body.notes !== undefined) {
      booking.notes = requireString(body.notes, 'notes', { max: 2000 }) || null;
    }
    if (status === 'delivered') {
      booking.delivered_at = optionalDate(body.delivered_at, 'delivered_at') || new Date();
    } else if (status === 'cancelled') {
      booking.delivered_at = null;
    }

    booking.status = status;
    booking.version = Number(booking.version || 1) + 1;
    const saved = await this.bookingRepo.save(booking);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.booking_status_changed',
      resource_type: 'freight_booking',
      resource_id: saved.id,
      metadata: {
        booking_number: saved.booking_number,
        from: previousStatus,
        to: status,
        lr_number: saved.lr_number,
        vehicle_number: saved.vehicle_number,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'freight.booking_status_changed', {
      booking_id: saved.id,
      booking_number: saved.booking_number,
      status: saved.status,
      lr_number: saved.lr_number,
      vehicle_number: saved.vehicle_number,
      delivered_at: saved.delivered_at,
    });

    return saved;
  }

  // ============================================================
  // Freight invoice reconciliation
  // ============================================================

  async createFreightInvoice(
    actor: any,
    body: Record<string, any>,
  ): Promise<FreightInvoice> {
    const orgId = actor.organization_id;
    requireFields(body, ['carrier_name', 'invoice_date', 'invoiced_amount']);
    optionalUuid(body.booking_id, 'booking_id');

    const carrierName = requireString(body.carrier_name, 'carrier_name', {
      required: true,
      min: 2,
      max: 200,
    });
    const invoiceDate = optionalDate(body.invoice_date, 'invoice_date') || new Date();
    const dueDate = optionalDate(body.due_date, 'due_date');
    const invoicedAmount = requireNumber(body.invoiced_amount, 'invoiced_amount', {
      required: true,
      min: 0.01,
      max: 1_000_000_000,
    })!;

    let linkedBooking: FreightBooking | null = null;
    if (body.booking_id) {
      linkedBooking = await this.bookingRepo.findOne({
        where: { id: body.booking_id, organization_id: orgId },
      });
      if (!linkedBooking) {
        throw new NotFoundException('Freight booking not found for this organisation');
      }
    }

    const invoiceNumber = await this.generateInvoiceNumber(orgId);

    const saved = await this.invoiceRepo.save(
      this.invoiceRepo.create({
        organization_id: orgId,
        booking_id: linkedBooking ? linkedBooking.id : null,
        invoice_number: invoiceNumber,
        carrier_name: linkedBooking?.carrier_name || carrierName,
        invoice_date: toDateString(invoiceDate),
        due_date: dueDate ? toDateString(dueDate) : null,
        invoiced_amount: round2(invoicedAmount),
        reconciled_amount: 0,
        variance: round2(invoicedAmount),
        status: 'unreconciled',
        notes: requireString(body.notes, 'notes', { max: 2000 }) || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.invoice_create',
      resource_type: 'freight_invoice',
      resource_id: saved.id,
      metadata: {
        invoice_number: saved.invoice_number,
        carrier_name: saved.carrier_name,
        booking_id: saved.booking_id,
        invoiced_amount: saved.invoiced_amount,
      },
    });

    return saved;
  }

  async listFreightInvoices(orgId: string, filters: { status?: string } = {}) {
    const qb = this.invoiceRepo
      .createQueryBuilder('i')
      .where('i.organization_id = :orgId', { orgId });

    if (
      filters.status &&
      FREIGHT_INVOICE_STATUSES.includes(filters.status as FreightInvoiceStatus)
    ) {
      qb.andWhere('i.status = :status', { status: filters.status });
    }

    return qb.orderBy('i.created_at', 'DESC').take(200).getMany();
  }

  async reconcileFreightInvoice(
    actor: any,
    id: string,
    body: Record<string, any>,
  ): Promise<FreightInvoice> {
    const orgId = actor.organization_id;
    const invoice = await this.invoiceRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Freight invoice not found');
    if (invoice.status === 'settled') {
      throw new ConflictException('A settled freight invoice cannot be reconciled');
    }

    const invoicedAmount = requireNumber(body.invoiced_amount, 'invoiced_amount', {
      required: true,
      min: 0,
      max: 1_000_000_000,
    })!;
    const reconciledRaw = requireNumber(body.reconciled_amount, 'reconciled_amount', {
      min: 0,
      max: 1_000_000_000,
    });
    const reconciledAmount = reconciledRaw === undefined ? invoicedAmount : reconciledRaw;
    const variance = round2(invoicedAmount - reconciledAmount);

    invoice.invoiced_amount = round2(invoicedAmount);
    invoice.reconciled_amount = round2(reconciledAmount);
    invoice.variance = variance;
    invoice.status = Math.abs(variance) < MATCH_TOLERANCE ? 'matched' : 'variance';
    invoice.notes =
      body.notes !== undefined
        ? requireString(body.notes, 'notes', { max: 2000 }) || null
        : invoice.notes;
    invoice.version = Number(invoice.version || 1) + 1;

    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.invoice_reconciled',
      resource_type: 'freight_invoice',
      resource_id: saved.id,
      metadata: {
        invoice_number: saved.invoice_number,
        booking_id: saved.booking_id,
        invoiced_amount: saved.invoiced_amount,
        reconciled_amount: saved.reconciled_amount,
        variance: saved.variance,
        status: saved.status,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'freight.invoice_reconciled', {
      invoice_id: saved.id,
      invoice_number: saved.invoice_number,
      booking_id: saved.booking_id,
      carrier_name: saved.carrier_name,
      invoiced_amount: saved.invoiced_amount,
      reconciled_amount: saved.reconciled_amount,
      variance: saved.variance,
      status: saved.status,
    });

    return saved;
  }

  async settleFreightInvoice(actor: any, id: string): Promise<FreightInvoice> {
    const orgId = actor.organization_id;
    const invoice = await this.invoiceRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!invoice) throw new NotFoundException('Freight invoice not found');
    if (invoice.status === 'settled') {
      throw new ConflictException('Freight invoice is already settled');
    }
    if (!['matched', 'variance', 'disputed'].includes(invoice.status)) {
      throw new ConflictException(
        `Cannot settle a freight invoice from status ${invoice.status}; reconcile it first`,
      );
    }

    invoice.status = 'settled';
    invoice.settled_at = new Date();
    invoice.version = Number(invoice.version || 1) + 1;
    const saved = await this.invoiceRepo.save(invoice);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'freight.invoice_settle',
      resource_type: 'freight_invoice',
      resource_id: saved.id,
      metadata: {
        invoice_number: saved.invoice_number,
        variance: saved.variance,
        invoiced_amount: saved.invoiced_amount,
        reconciled_amount: saved.reconciled_amount,
      },
    });

    return saved;
  }

  // ============================================================
  // Spend report
  // ============================================================

  async getSpendReport(orgId: string, filters: SpendReportFilters = {}) {
    const months = Math.min(
      24,
      Math.max(
        1,
        Math.round(
          requireNumber(filters.months ?? 6, 'months', { min: 1, max: 24 }) ?? 6,
        ),
      ),
    );

    const [bookings, invoices] = await Promise.all([
      this.bookingRepo.find({ where: { organization_id: orgId } }),
      this.invoiceRepo.find({ where: { organization_id: orgId } }),
    ]);

    const billable = bookings.filter((b) => b.status !== 'cancelled');
    const totalSpend = round2(
      billable.reduce((sum, b) => sum + Number(b.total_cost || 0), 0),
    );

    const now = new Date();
    const buckets: Array<{ month: string; label: string; spend: number; bookings: number }> = [];
    for (let offset = months - 1; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
      buckets.push({
        month: toMonthKey(date),
        label: `${date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${String(
          date.getUTCFullYear(),
        ).slice(2)}`,
        spend: 0,
        bookings: 0,
      });
    }
    const bucketByKey = new Map(buckets.map((bucket) => [bucket.month, bucket]));

    const byCarrier = new Map<
      string,
      { carrier_name: string; spend: number; bookings: number; transit_total: number }
    >();
    const byMode = new Map<string, { mode: string; spend: number; bookings: number }>();

    for (const booking of billable) {
      const bucket = bucketByKey.get(toMonthKey(booking.created_at));
      if (bucket) {
        bucket.spend = round2(bucket.spend + Number(booking.total_cost || 0));
        bucket.bookings += 1;
      }

      const carrier = booking.carrier_name || 'Unspecified carrier';
      const carrierRow = byCarrier.get(carrier) || {
        carrier_name: carrier,
        spend: 0,
        bookings: 0,
        transit_total: 0,
      };
      carrierRow.spend = round2(carrierRow.spend + Number(booking.total_cost || 0));
      carrierRow.bookings += 1;
      carrierRow.transit_total += Number(booking.transit_days || 0);
      byCarrier.set(carrier, carrierRow);

      const mode = String(booking.mode || 'road');
      const modeRow = byMode.get(mode) || { mode, spend: 0, bookings: 0 };
      modeRow.spend = round2(modeRow.spend + Number(booking.total_cost || 0));
      modeRow.bookings += 1;
      byMode.set(mode, modeRow);
    }

    const carrierRows = Array.from(byCarrier.values())
      .map((row) => ({
        carrier_name: row.carrier_name,
        spend: row.spend,
        bookings: row.bookings,
        share_pct: totalSpend ? round2((row.spend / totalSpend) * 100) : 0,
        avg_transit_days: Number(
          (row.transit_total / Math.max(1, row.bookings)).toFixed(1),
        ),
      }))
      .sort((a, b) => b.spend - a.spend || a.carrier_name.localeCompare(b.carrier_name));

    const modeRows = Array.from(byMode.values())
      .map((row) => ({
        ...row,
        share_pct: totalSpend ? round2((row.spend / totalSpend) * 100) : 0,
      }))
      .sort((a, b) => b.spend - a.spend);

    const varianceInvoices = invoices.filter(
      (i) => i.status === 'variance' || i.status === 'disputed',
    );

    return {
      months,
      generated_at: new Date().toISOString(),
      total_freight_spend: totalSpend,
      total_bookings: bookings.length,
      billable_bookings: billable.length,
      cancelled_bookings: bookings.length - billable.length,
      avg_booking_cost: billable.length ? round2(totalSpend / billable.length) : 0,
      monthly_series: buckets,
      carrier_breakdown: carrierRows,
      mode_breakdown: modeRows,
      invoice_variance: {
        count: varianceInvoices.length,
        value: round2(varianceInvoices.reduce((sum, i) => sum + Number(i.variance || 0), 0)),
      },
    };
  }

  // ============================================================
  // Field validators (shared by create + update)
  // ============================================================

  private validateMode(value: unknown): FreightMode {
    if (value === undefined || value === null || value === '') return 'road';
    return requireEnum(value, 'mode', FREIGHT_MODES);
  }

  private validateServiceLevel(value: unknown): FreightServiceLevel {
    if (value === undefined || value === null || value === '') return 'standard';
    return requireEnum(value, 'service_level', FREIGHT_SERVICE_LEVELS);
  }

  private validateRateBasis(value: unknown): FreightRateBasis {
    if (value === undefined || value === null || value === '') return 'per_kg';
    return requireEnum(value, 'rate_basis', FREIGHT_RATE_BASES);
  }

  private validateSurchargeType(value: unknown): FreightSurchargeType {
    if (value === undefined || value === null || value === '') return 'none';
    return requireEnum(value, 'surcharge_type', FREIGHT_SURCHARGE_TYPES);
  }

  private validateRate(value: unknown): number {
    const rate = requireNumber(value, 'rate', {
      required: true,
      min: 0.0001,
      max: 1_000_000_000,
    })!;
    return round2(rate);
  }

  private validateMinCharge(value: unknown): number {
    const minCharge = requireNumber(value, 'min_charge', { min: 0, max: 1_000_000_000 }) ?? 0;
    return round2(minCharge);
  }

  private validateFuelPct(value: unknown): number {
    const pct = requireNumber(value, 'fuel_surcharge_pct', { min: 0, max: 100 }) ?? 0;
    return round2(pct);
  }

  private validateTransitDays(value: unknown): number {
    const days = requireNumber(value, 'transit_days', { min: 0, max: 3650 }) ?? 1;
    return Math.max(0, Math.round(days));
  }

  private validateDistanceKm(value: unknown): number {
    const distance = requireNumber(value, 'distance_km', { min: 0, max: 100000 }) ?? 0;
    return Math.max(0, Math.round(distance));
  }

  // ============================================================
  // Document numbers
  // ============================================================

  /**
   * UTC day stamp used by every freight document number (`FRT-20261130-0001`).
   */
  private documentStamp(): string {
    return new Date().toISOString().slice(0, 10).replace(/-/g, '');
  }

  /**
   * Sequences already issued to this tenant for the current day.
   *
   * The numbering is derived from the tenant's own documents, so the next
   * number is one past the highest sequence in use and a document can always
   * be traced back to the organisation's numbering history. Nothing random is
   * involved.
   */
  private async loadUsedSequences(
    repo: Repository<FreightBooking> | Repository<FreightInvoice>,
    column: 'booking_number' | 'invoice_number',
    documentPrefix: string,
    orgId: string,
  ): Promise<number[]> {
    const rows = await repo
      .createQueryBuilder('doc')
      .where('doc.organization_id = :orgId', { orgId })
      .andWhere(`doc.${column} LIKE :documentPrefix`, {
        documentPrefix: `${documentPrefix}%`,
      })
      .orderBy(`doc.${column}`, 'DESC')
      .take(200)
      .getMany();

    const sequences: number[] = [];
    for (const row of rows) {
      const match = /-(\d{4})$/.exec(String((row as any)[column] ?? ''));
      if (match) sequences.push(Number(match[1]));
    }
    return sequences;
  }

  /**
   * Candidate sequences to try, in order. The first candidate continues the
   * tenant's daily sequence; the rest cover the (rare) case where another
   * transaction claimed the same number between the scan and the insert.
   */
  private candidateSequences(used: number[]): number[] {
    const highest = Math.max(999, ...used);
    const candidates: number[] = [];
    for (let offset = 0; offset < 100; offset += 1) {
      let sequence = highest + 1 + offset;
      if (sequence > 9999) sequence = 1000 + offset;
      candidates.push(sequence);
    }
    return candidates;
  }

  private async generateBookingNumber(
    orgId: string,
    repo: Repository<FreightBooking>,
  ): Promise<string> {
    const documentPrefix = `FRT-${this.documentStamp()}-`;
    const used = await this.loadUsedSequences(
      repo,
      'booking_number',
      documentPrefix,
      orgId,
    );

    for (const sequence of this.candidateSequences(used)) {
      const candidate = `${documentPrefix}${String(sequence).padStart(4, '0')}`;
      const existing = await repo.findOne({
        where: { organization_id: orgId, booking_number: candidate },
      });
      if (!existing) return candidate;
    }

    throw new ConflictException(
      'Could not allocate a unique freight booking number for this organisation',
    );
  }

  private async generateInvoiceNumber(orgId: string): Promise<string> {
    const documentPrefix = `FIV-${this.documentStamp()}-`;
    const used = await this.loadUsedSequences(
      this.invoiceRepo,
      'invoice_number',
      documentPrefix,
      orgId,
    );

    for (const sequence of this.candidateSequences(used)) {
      const candidate = `${documentPrefix}${String(sequence).padStart(4, '0')}`;
      const existing = await this.invoiceRepo.findOne({
        where: { organization_id: orgId, invoice_number: candidate },
      });
      if (!existing) return candidate;
    }

    throw new ConflictException(
      'Could not allocate a unique freight invoice number for this organisation',
    );
  }

  async listCarriers(orgId: string): Promise<FreightCarrier[]> {
    return this.carrierRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createCarrier(actor: any, body: Record<string, any>): Promise<FreightCarrier> {
    if (!body?.name || !String(body.name).trim()) {
      throw new BadRequestException('Carrier name is required');
    }
    const modes = Array.isArray(body.modes) ? body.modes : [];
    const primaryMode = FREIGHT_MODES.includes(body.mode)
      ? body.mode
      : FREIGHT_MODES.includes(modes[0])
        ? modes[0]
        : 'road';
    const carrier = this.carrierRepo.create({
      organization_id: actor.organization_id,
      name: String(body.name).trim().slice(0, 200),
      mode: primaryMode,
      status: 'active',
      contact_person: String(body.contact_name || body.contact_person || '').slice(0, 60),
      contact_phone: String(body.contact_phone || '').slice(0, 40),
      contact_email: String(body.contact_email || '').slice(0, 200),
      gstin: String(body.gstin || '').slice(0, 40),
      service_lanes: Array.isArray(modes) ? modes.join(',') : '',
    });
    return this.carrierRepo.save(carrier);
  }

  async listRateCards(orgId: string): Promise<FreightRate[]> {
    return this.rateRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async createRateCard(actor: any, body: Record<string, any>): Promise<FreightRate> {
    const carrierId = body.carrier_id || '00000000-0000-0000-0000-000000000000';
    const rate = this.rateRepo.create({
      organization_id: actor.organization_id,
      carrier_id: carrierId,
      carrier_name: String(body.carrier_name || '').slice(0, 200),
      origin_pin: String(body.origin_pin || body.origin_zone || '').slice(0, 20),
      origin_city: String(body.origin_city || body.origin_zone || '').slice(0, 200),
      destination_pin: String(body.destination_pin || body.dest_zone || '').slice(0, 20),
      destination_city: String(body.destination_city || body.dest_zone || '').slice(0, 200),
      mode: String(body.mode || 'road').slice(0, 20),
      rate_basis: FREIGHT_RATE_BASES.includes(body.basis || body.rate_basis)
        ? (body.basis || body.rate_basis)
        : 'per_kg',
      rate: Number(body.rate || 0),
      min_charge: Number(body.min_charge || 0),
      fuel_surcharge_pct: Number(body.fuel_surcharge_percent || body.fuel_surcharge_pct || 0),
      transit_days: Number(body.transit_days || 3),
      currency: String(body.currency || 'INR').slice(0, 10),
      is_active: true,
    });
    return this.rateRepo.save(rate);
  }
}