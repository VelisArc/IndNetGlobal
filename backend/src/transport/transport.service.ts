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
import { InboundService } from '../inbound/inbound.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalUuid,
  requireDate,
  requireNumber,
  requireUuid,
} from '../utils/validation.util';
import { FREIGHT_TRANSITIONS, FREIGHT_VEHICLES, VEHICLE_PROFILE, computeFreightCharges, expectedDeliveryDate, freightGstPercent, pincodeZone, FreightBookingStatus, FreightMode, FreightRateBasis, FreightVehicle, TransportBooking, TransportCarrier, TransportRateCard } from './entities/transport.entity';

interface Actor {
  id: string;
  organization_id: string;
  role?: string;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const ALLOWED_TO: FreightBookingStatus[] = [
  'booked',
  'assigned',
  'picked_up',
  'in_transit',
  'at_destination',
  'delivered',
  'cancelled',
];

@Injectable()
export class TransportService {
  private readonly logger = new Logger(TransportService.name);

  constructor(
    @InjectRepository(TransportCarrier)
    private readonly carrierRepo: Repository<TransportCarrier>,
    @InjectRepository(TransportRateCard)
    private readonly rateCardRepo: Repository<TransportRateCard>,
    @InjectRepository(TransportBooking)
    private readonly bookingRepo: Repository<TransportBooking>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly inboundService?: InboundService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  /* ---------------- carriers ---------------- */

  async listCarriers(orgId: string, includeInactive = false) {
    const rows = await this.carrierRepo.find({
      where: { organization_id: orgId },
      order: { name: 'ASC' },
    });
    return includeInactive ? rows : rows.filter((row) => row.is_active);
  }

  async createCarrier(actor: Actor, body: Record<string, any>): Promise<TransportCarrier> {
    if (!body || !body.name) {
      throw new BadRequestException('carrier name is required');
    }
    const modes = (Array.isArray(body.modes) ? body.modes : ['road']).filter((mode: string) =>
      ['road', 'rail', 'air', 'sea', 'courier'].includes(mode),
    );
    const saved = await this.carrierRepo.save({
      organization_id: actor.organization_id,
      name: String(body.name).slice(0, 200),
      code: String(body.code ?? '')
        .toUpperCase()
        .slice(0, 20),
      gstin: String(body.gstin ?? '')
        .toUpperCase()
        .slice(0, 15),
      contact_name: String(body.contact_name ?? '').slice(0, 120),
      contact_phone: String(body.contact_phone ?? '').slice(0, 20),
      contact_email: String(body.contact_email ?? '').slice(0, 150),
      modes: modes.length ? modes : ['road'],
      is_active: body.is_active ?? true,
      notes: String(body.notes ?? '').slice(0, 2000),
    } as any);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'transport.carrier_create',
      resource_type: 'transport_carriers',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    return saved;
  }

  async updateCarrier(
    actor: Actor,
    id: string,
    body: Record<string, any>,
  ): Promise<TransportCarrier> {
    requireUuid(id, 'carrier id');
    const carrier = await this.carrierRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!carrier) throw new NotFoundException('Carrier not found');
    const modes = Array.isArray(body.modes)
      ? body.modes.filter((mode: string) =>
          ['road', 'rail', 'air', 'sea', 'courier'].includes(mode),
        )
      : carrier.modes;
    if (body.name !== undefined) carrier.name = String(body.name).slice(0, 200);
    if (body.code !== undefined) {
      carrier.code = String(body.code).toUpperCase().slice(0, 20);
    }
    if (body.gstin !== undefined) {
      carrier.gstin = String(body.gstin).toUpperCase().slice(0, 15);
    }
    if (body.contact_name !== undefined) {
      carrier.contact_name = String(body.contact_name).slice(0, 120);
    }
    if (body.contact_phone !== undefined) {
      carrier.contact_phone = String(body.contact_phone).slice(0, 20);
    }
    if (body.contact_email !== undefined) {
      carrier.contact_email = String(body.contact_email).slice(0, 150);
    }
    if (body.notes !== undefined) carrier.notes = String(body.notes).slice(0, 2000);
    carrier.modes = modes.length ? modes : carrier.modes;
    if (body.is_active !== undefined) carrier.is_active = Boolean(body.is_active);
    const saved = await this.carrierRepo.save(carrier);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'transport.carrier_update',
      resource_type: 'transport_carriers',
      resource_id: saved.id,
      metadata: { is_active: saved.is_active },
    });
    return saved;
  }

  /* ---------------- rate cards ---------------- */

  async listRateCards(orgId: string, lane?: { from?: string; to?: string }) {
    const rows = await this.rateCardRepo.find({
      where: { organization_id: orgId },
      order: { origin_zone: 'ASC', dest_zone: 'ASC' },
    });
    const from = lane?.from ? pincodeZone(lane.from).zone : undefined;
    const to = lane?.to ? pincodeZone(lane.to).zone : undefined;
    return rows.filter((card) => {
      if (from && card.origin_zone !== from && card.origin_zone !== '*') return false;
      if (to && card.dest_zone !== to && card.dest_zone !== '*') return false;
      return true;
    });
  }

  async createRateCard(actor: Actor, body: Record<string, any>): Promise<TransportRateCard> {
    for (const field of ['origin_zone', 'dest_zone', 'vehicle_type', 'basis', 'rate']) {
      if (!body || body[field] === undefined || body[field] === '') {
        throw new BadRequestException(`${field} is required`);
      }
    }
    const vehicle = String(body.vehicle_type) as FreightVehicle;
    if (!FREIGHT_VEHICLES.includes(vehicle)) {
      throw new BadRequestException(`Unsupported vehicle_type ${body.vehicle_type}`);
    }
    const basis = String(body.basis) as FreightRateBasis;
    if (!['per_trip', 'per_kg', 'per_quintal', 'per_km'].includes(basis)) {
      throw new BadRequestException(`Unsupported basis ${body.basis}`);
    }
    optionalUuid(body.carrier_id, 'carrier_id');
    const saved = await this.rateCardRepo.save({
      organization_id: actor.organization_id,
      carrier_id: body.carrier_id ?? null,
      origin_zone: String(body.origin_zone).slice(0, 40),
      dest_zone: String(body.dest_zone).slice(0, 40),
      vehicle_type: vehicle,
      basis,
      rate: Math.max(0, requireNumber(body.rate, 'rate', { required: true })!),
      min_charge: Math.max(
        0,
        requireNumber(body.min_charge, 'min_charge', { min: 0 }) ?? 0,
      ),
      fuel_surcharge_percent: Math.max(
        0,
        requireNumber(body.fuel_surcharge_percent, 'fuel_surcharge_percent', { min: 0 }) ?? 8,
      ),
      docket_charge: Math.max(
        0,
        requireNumber(body.docket_charge, 'docket_charge', { min: 0 }) ?? 60,
      ),
      transit_days: Math.max(
        1,
        requireNumber(body.transit_days, 'transit_days', { min: 1 }) ?? 3,
      ),
      is_active: body.is_active ?? true,
    } as any);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'transport.rate_card_create',
      resource_type: 'transport_rate_cards',
      resource_id: saved.id,
      metadata: {
        origin_zone: saved.origin_zone,
        dest_zone: saved.dest_zone,
        vehicle_type: saved.vehicle_type,
      },
    });
    return saved;
  }

  async deactivateRateCard(actor: Actor, id: string): Promise<TransportRateCard> {
    requireUuid(id, 'rate card id');
    const card = await this.rateCardRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!card) throw new NotFoundException('Rate card not found');
    card.is_active = false;
    const saved = await this.rateCardRepo.save(card);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'transport.rate_card_deactivate',
      resource_type: 'transport_rate_cards',
      resource_id: saved.id,
      metadata: { lane: `${saved.origin_zone}->${saved.dest_zone}` },
    });
    return saved;
  }

  /* ---------------- quoting ---------------- */

  /**
   * Ranked freight quotes for a lane. Falls back to the marketplace default
   * card (origin '*' or dest '*') when no lane-specific card exists.
   */
  async quoteFreight(
    orgId: string,
    body: Record<string, any>,
  ): Promise<{ from_zone: string; to_zone: string; quotes: any[] }> {
    for (const field of ['from_pincode', 'to_pincode', 'weight_kg']) {
      if (!body || body[field] === undefined || body[field] === '') {
        throw new BadRequestException(`${field} is required`);
      }
    }
    const fromZone = pincodeZone(String(body.from_pincode));
    const toZone = pincodeZone(String(body.to_pincode));
    if (fromZone.zone === 'unknown' || toZone.zone === 'unknown') {
      throw new BadRequestException(
        'Could not resolve one of the pincodes to a freight zone',
      );
    }
    const weight = Math.max(0, requireNumber(body.weight_kg, 'weight_kg', { required: true })!);

    const cards = await this.rateCardRepo.find({
      where: { organization_id: orgId, is_active: true },
    });
    const exact = cards.filter(
      (card) => card.origin_zone === fromZone.zone && card.dest_zone === toZone.zone,
    );
    const wildcard = cards.filter(
      (card) =>
        (card.origin_zone === fromZone.zone || card.origin_zone === '*') &&
        (card.dest_zone === toZone.zone || card.dest_zone === '*'),
    );
    const pool = exact.length ? exact : wildcard;
    if (!pool.length) {
      throw new BadRequestException(
        `No active rate card covers lane ${fromZone.zone} -> ${toZone.zone}`,
      );
    }

    const carriers = await this.carrierRepo.find({ where: { organization_id: orgId } });
    const carrierById = new Map(carriers.map((c) => [c.id, c]));
    const mode = String(body.mode ?? 'road') as FreightMode;

    const quotes = pool
      .map((card) => {
        const profile = VEHICLE_PROFILE[card.vehicle_type];
        const carrier = card.carrier_id ? carrierById.get(card.carrier_id) : undefined;
        const breakdown = computeFreightCharges({
          vehicle_type: card.vehicle_type,
          rate: Number(card.rate),
          basis: card.basis,
          weight_kg: weight,
          min_charge: Number(card.min_charge ?? 0),
          fuel_surcharge_percent: Number(card.fuel_surcharge_percent ?? 0),
          docket_charge: Number(card.docket_charge ?? 0),
          hamali_charge: Number(body.hamali_charge ?? 0),
          other_charge: Number(body.other_charge ?? 0),
          distance_km: Number(body.distance_km ?? 0),
          gst_percent: freightGstPercent(mode, Boolean(body.reverse_charge)),
          reverse_charge: Boolean(body.reverse_charge),
        });
        return {
          rate_card_id: card.id,
          carrier_id: card.carrier_id ?? null,
          carrier_name: carrier?.name ?? 'Marketplace carrier',
          vehicle_type: card.vehicle_type,
          vehicle_label: profile?.label ?? card.vehicle_type,
          capacity_kg: profile?.capacity_kg ?? null,
          transit_days: Number(card.transit_days ?? 3),
          expected_delivery: expectedDeliveryDate(
            requireDate(body.ship_date ?? new Date().toISOString().slice(0, 10), 'ship_date'),
            Number(card.transit_days ?? 3),
          ),
          breakdown,
        };
      })
      .sort((a, b) => a.breakdown.grand_total - b.breakdown.grand_total);

    return { from_zone: fromZone.zone, to_zone: toZone.zone, quotes };
  }

  /* ---------------- bookings ---------------- */

  async listBookings(
    orgId: string,
    query: { status?: string; carrier_id?: string; q?: string } = {},
  ) {
    const rows = await this.bookingRepo.find({
      where: { organization_id: orgId },
      order: { booking_date: 'DESC' },
    });
    const q = String(query.q ?? '')
      .trim()
      .toLowerCase();
    return rows.filter((row) => {
      if (query.status && row.status !== query.status) return false;
      if (query.carrier_id && row.carrier_id !== query.carrier_id) return false;
      if (!q) return true;
      return (
        row.booking_number.toLowerCase().includes(q) ||
        row.lr_number.toLowerCase().includes(q) ||
        row.carrier_name.toLowerCase().includes(q)
      );
    });
  }

  async createBooking(actor: Actor, body: Record<string, any>): Promise<TransportBooking> {
    for (const field of ['vehicle_type', 'from_pincode', 'to_pincode', 'weight_kg']) {
      if (!body || body[field] === undefined || body[field] === '') {
        throw new BadRequestException(`${field} is required`);
      }
    }
    const vehicle = String(body.vehicle_type) as FreightVehicle;
    if (!FREIGHT_VEHICLES.includes(vehicle)) {
      throw new BadRequestException(`Unsupported vehicle_type ${body.vehicle_type}`);
    }
    const weight = Math.max(0, requireNumber(body.weight_kg, 'weight_kg', { required: true })!);
    if (!VEHICLE_PROFILE[vehicle]) {
      throw new BadRequestException('Vehicle profile is not configured');
    }
    if (weight > VEHICLE_PROFILE[vehicle].capacity_kg) {
      throw new BadRequestException(
        `Weight ${weight}kg exceeds ${VEHICLE_PROFILE[vehicle].label} capacity of ${VEHICLE_PROFILE[vehicle].capacity_kg}kg`,
      );
    }
    optionalUuid(body.carrier_id, 'carrier_id');

    let carrier: TransportCarrier | null = null;
    if (body.carrier_id) {
      carrier = await this.carrierRepo.findOne({
        where: { id: body.carrier_id, organization_id: actor.organization_id },
      });
      if (!carrier) throw new NotFoundException('Carrier not found');
    }

    // Resolve the applicable rate card (lane exact → wildcard fallback).
    const fromZone = pincodeZone(String(body.from_pincode));
    const toZone = pincodeZone(String(body.to_pincode));
    const cards = await this.rateCardRepo.find({
      where: { organization_id: actor.organization_id, is_active: true },
    });
    const card = body.rate_card_id
      ? cards.find((c) => c.id === body.rate_card_id)
      : cards.find(
          (c) =>
            c.origin_zone === fromZone.zone &&
            c.dest_zone === toZone.zone &&
            c.vehicle_type === vehicle,
        ) ??
        cards.find(
          (c) =>
            (c.origin_zone === fromZone.zone || c.origin_zone === '*') &&
            (c.dest_zone === toZone.zone || c.dest_zone === '*') &&
            c.vehicle_type === vehicle,
        );
    if (!card) {
      throw new BadRequestException(
        `No active rate card for lane ${fromZone.zone} -> ${toZone.zone} with ${vehicle}`,
      );
    }

    const mode = String(body.mode ?? 'road') as FreightMode;
    const reverseCharge = Boolean(body.reverse_charge);
    const breakdown = computeFreightCharges({
      vehicle_type: vehicle,
      rate: Number(card.rate),
      basis: card.basis,
      weight_kg: weight,
      min_charge: Number(card.min_charge ?? 0),
      fuel_surcharge_percent: Number(card.fuel_surcharge_percent ?? 0),
      docket_charge: Number(card.docket_charge ?? 0),
      hamali_charge: Number(body.hamali_charge ?? 0),
      other_charge: Number(body.other_charge ?? 0),
      distance_km: Number(body.distance_km ?? 0),
      gst_percent: freightGstPercent(mode, reverseCharge),
      reverse_charge: reverseCharge,
    });

    const bookingDate = requireDate(
      body.booking_date ?? new Date().toISOString().slice(0, 10),
      'booking_date',
    );
    const transitDays = Number(card.transit_days ?? 3);
    const bookingNumber = await this.nextBookingNumber(actor.organization_id);

    const saved = await this.bookingRepo.save({
      organization_id: actor.organization_id,
      booking_number: bookingNumber,
      carrier_id: card.carrier_id ?? body.carrier_id ?? null,
      carrier_name: carrier?.name ?? 'Marketplace carrier',
      vehicle_type: vehicle,
      mode,
      status: 'booked',
      from_pincode: String(body.from_pincode)
        .replace(/[^0-9]/g, '')
        .slice(0, 15),
      from_city: String(body.from_city ?? fromZone.label).slice(0, 120),
      from_state: String(body.from_state ?? '').slice(0, 60),
      to_pincode: String(body.to_pincode)
        .replace(/[^0-9]/g, '')
        .slice(0, 15),
      to_city: String(body.to_city ?? toZone.label).slice(0, 120),
      to_state: String(body.to_state ?? '').slice(0, 60),
      consignment_weight_kg: weight,
      chargeable_weight_kg: breakdown.chargeable_weight_kg,
      declared_value: Math.max(0, Number(body.declared_value ?? 0)),
      distance_km: Math.max(0, Number(body.distance_km ?? 0)),
      transit_days: transitDays,
      booking_date: bookingDate.toISOString().slice(0, 10),
      expected_delivery: expectedDeliveryDate(bookingDate, transitDays),
      freight_subtotal: breakdown.subtotal,
      gst_amount: breakdown.gst_amount,
      grand_total: breakdown.grand_total,
      reverse_charge: reverseCharge,
      charge_breakdown: breakdown,
      vehicle_number: String(body.vehicle_number ?? '')
        .toUpperCase()
        .slice(0, 20),
      driver_name: String(body.driver_name ?? '').slice(0, 120),
      driver_phone: String(body.driver_phone ?? '').slice(0, 20),
      linked_inbound_plan_id: body.linked_inbound_plan_id ?? null,
      linked_inbound_receipt_id: body.linked_inbound_receipt_id ?? null,
      linked_reference: String(body.linked_reference ?? '').slice(0, 500),
      notes: String(body.notes ?? '').slice(0, 2000),
      created_by: actor.id,
    } as any);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'transport.booking_create',
      resource_type: 'transport_bookings',
      resource_id: saved.id,
      metadata: {
        booking_number: bookingNumber,
        vehicle_type: vehicle,
        grand_total: breakdown.grand_total,
      },
    });
    await this.webhooks?.dispatchEvent(
      actor.organization_id,
      'freight.booked',
      {
        booking_id: saved.id,
        booking_number: bookingNumber,
        carrier_name: saved.carrier_name,
        from_pincode: saved.from_pincode,
        to_pincode: saved.to_pincode,
        grand_total: breakdown.grand_total,
        expected_delivery: saved.expected_delivery,
      },
    );
    return saved;
  }

  private async nextBookingNumber(orgId: string): Promise<string> {
    const latest = await this.bookingRepo.findOne({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    const year = new Date().getFullYear();
    const nextSeq = latest?.booking_number
      ? String(Number(latest.booking_number.split('/').pop() ?? '0') + 1).padStart(5, '0')
      : '00001';
    return `FB/${year}/${nextSeq}`;
  }

  async transitionBooking(
    actor: Actor,
    id: string,
    toStatus: string,
    body: Record<string, any> = {},
  ): Promise<TransportBooking> {
    requireUuid(id, 'booking id');
    const target = String(toStatus) as FreightBookingStatus;
    if (!ALLOWED_TO.includes(target)) {
      throw new BadRequestException(`Unsupported status ${toStatus}`);
    }
    const booking = await this.bookingRepo.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!booking) throw new NotFoundException('Transport booking not found');
    const allowed = FREIGHT_TRANSITIONS[booking.status];
    if (!allowed.includes(target)) {
      throw new ConflictException(
        `Cannot move booking from ${booking.status} to ${target}`,
      );
    }
    if (target === 'picked_up' && !String(body.lr_number ?? '').trim()) {
      throw new BadRequestException(
        'lr_number (lorry receipt) is required before pick-up',
      );
    }

    const previousStatus = booking.status;
    booking.status = target;
    booking.status_note = String(body.note ?? '').slice(0, 2000);
    booking.version = Number(booking.version ?? 1) + 1;
    if (body.lr_number !== undefined) {
      booking.lr_number = String(body.lr_number).toUpperCase().slice(0, 30);
    }
    if (body.vehicle_number !== undefined) {
      booking.vehicle_number = String(body.vehicle_number).toUpperCase().slice(0, 20);
    }
    if (body.driver_name !== undefined) {
      booking.driver_name = String(body.driver_name).slice(0, 120);
    }
    if (body.driver_phone !== undefined) {
      booking.driver_phone = String(body.driver_phone).slice(0, 20);
    }
    if (body.pod_document_url !== undefined) {
      booking.pod_document_url = String(body.pod_document_url).slice(0, 500);
    }
    if (target === 'delivered') {
      booking.delivered_at = new Date();
    }
    const saved = await this.bookingRepo.save(booking);

    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: `transport.booking_${target}`,
      resource_type: 'transport_bookings',
      resource_id: saved.id,
      metadata: { from: previousStatus, to: target, lr_number: saved.lr_number },
    });

    const topic =
      target === 'picked_up'
        ? 'freight.dispatched'
        : target === 'delivered'
          ? 'freight.delivered'
          : target === 'cancelled'
            ? 'freight.cancelled'
            : 'freight.in_transit';
    await this.webhooks?.dispatchEvent(actor.organization_id, topic, {
      booking_id: saved.id,
      booking_number: saved.booking_number,
      from_status: previousStatus,
      to_status: target,
      lr_number: saved.lr_number,
      grand_total: saved.grand_total,
    });

    // Delivered freight is a real landed cost on the linked receipt.
    if (target === 'delivered' && this.inboundService) {
      await this.allocateLandedCost(actor, saved);
    }
    return saved;
  }

  private async allocateLandedCost(actor: Actor, booking: TransportBooking): Promise<void> {
    if (!booking.linked_inbound_plan_id || !booking.linked_inbound_receipt_id) return;
    if (!this.inboundService) return;
    try {
      await this.inboundService.addLandedCost(
        { ...actor, role: actor.role || 'operations' } as any,
        booking.linked_inbound_plan_id,
        {
        receipt_id: booking.linked_inbound_receipt_id,
        cost_type: 'freight',
        description: `Freight ${booking.booking_number} (${booking.carrier_name})`,
        amount: Number(booking.grand_total),
        currency: 'INR',
        client_request_id: `freight-${booking.id}`,
      });
      await this.auditService.log({
        organization_id: booking.organization_id,
        actor_user_id: actor.id,
        action: 'transport.landed_cost_allocated',
        resource_type: 'transport_bookings',
        resource_id: booking.id,
        metadata: { plan_id: booking.linked_inbound_plan_id, amount: booking.grand_total },
      });
    } catch (error) {
      // Allocation must never fail the delivery itself; the failure is
      // recorded and the charge can be posted manually from the receipt.
      this.logger.error(
        `Freight landed-cost allocation failed for booking ${booking.booking_number}: ${(error as Error).message}`,
      );
      await this.auditService
        .log({
          organization_id: booking.organization_id,
          actor_user_id: actor.id,
          action: 'transport.landed_cost_failed',
          resource_type: 'transport_bookings',
          resource_id: booking.id,
          metadata: { error: (error as Error).message },
        })
        .catch(() => undefined);
    }
  }

  /** Zone-distance heuristic used for e-way bill distance declarations. */
  estimateDistance(fromPincode: string, to_pincode: string): number {
    const from = String(fromPincode).replace(/[^0-9]/g, '');
    const to = String(to_pincode).replace(/[^0-9]/g, '');
    if (from.length < 6 || to.length < 6) {
      throw new BadRequestException('Both pincodes must be six digits');
    }
    const lat1 = 8 + Number(from.slice(0, 2)) * 0.4;
    const lon1 = 68 + Number(from.slice(2, 4)) * 0.4;
    const lat2 = 8 + Number(to.slice(0, 2)) * 0.4;
    const lon2 = 68 + Number(to.slice(2, 4)) * 0.4;
    const km = Math.sqrt((lat1 - lat2) ** 2 + (lon1 - lon2) ** 2) * 111;
    return round2(Math.max(15, Math.round(km * 1.25)));
  }

  async getSummary(orgId: string) {
    const [bookings, carriers, cards] = await Promise.all([
      this.bookingRepo.find({ where: { organization_id: orgId } }),
      this.carrierRepo.find({ where: { organization_id: orgId } }),
      this.rateCardRepo.find({ where: { organization_id: orgId, is_active: true } }),
    ]);
    const active = bookings.filter(
      (b) => b.status !== 'delivered' && b.status !== 'cancelled',
    );
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const spend = bookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((sum, b) => sum + Number(b.grand_total ?? 0), 0);
    const totalWeight = bookings.reduce(
      (sum, b) => sum + Number(b.consignment_weight_kg ?? 0),
      0,
    );

    const perCarrier = new Map<string, { carrier: string; bookings: number; spend: number }>();
    for (const booking of bookings) {
      if (booking.status === 'cancelled') continue;
      const bucket = perCarrier.get(booking.carrier_name) ?? {
        carrier: booking.carrier_name,
        bookings: 0,
        spend: 0,
      };
      bucket.bookings += 1;
      bucket.spend = round2(bucket.spend + Number(booking.grand_total ?? 0));
      perCarrier.set(booking.carrier_name, bucket);
    }

    const overdue = active.filter((b) => {
      if (!b.expected_delivery) return false;
      return new Date(b.expected_delivery).getTime() < Date.now();
    });

    return {
      total_bookings: bookings.length,
      active_bookings: active.length,
      delivered_bookings: delivered.length,
      overdue_bookings: overdue.length,
      freight_spend: round2(spend),
      total_weight_kg: round2(totalWeight),
      average_cost_per_kg: totalWeight > 0 ? round2(spend / totalWeight) : 0,
      active_carriers: carriers.filter((c) => c.is_active).length,
      active_rate_cards: cards.length,
      by_carrier: [...perCarrier.values()].sort((a, b) => b.spend - a.spend),
      vehicle_fleet: FREIGHT_VEHICLES.map((vehicle) => ({
        vehicle_type: vehicle,
        label: VEHICLE_PROFILE[vehicle].label,
        capacity_kg: VEHICLE_PROFILE[vehicle].capacity_kg,
        min_weight_kg: VEHICLE_PROFILE[vehicle].min_weight_kg,
      })),
    };
  }
}
