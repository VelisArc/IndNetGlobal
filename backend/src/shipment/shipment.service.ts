import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { Shipment } from './entities/shipment.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { AuditService } from '../audit/audit.service';
import { optionalDate, parseBoundedInt, requireNumber, requireString, requireUuid } from '../utils/validation.util';

@Injectable()
export class ShipmentService {
  private readonly logger = new Logger(ShipmentService.name);

  private readonly carrierRates: Record<
    string,
    {
      per_kg: number;
      per_cbm: number;
      base_fee: number;
      transit_days: { domestic: number; international: number };
    }
  > = {
    BlueDart: {
      per_kg: 80,
      per_cbm: 0,
      base_fee: 150,
      transit_days: { domestic: 2, international: 5 },
    },
    Delhivery: {
      per_kg: 60,
      per_cbm: 0,
      base_fee: 100,
      transit_days: { domestic: 3, international: 7 },
    },
    DTDC: {
      per_kg: 50,
      per_cbm: 0,
      base_fee: 80,
      transit_days: { domestic: 3, international: 6 },
    },
    DHL: {
      per_kg: 350,
      per_cbm: 0,
      base_fee: 800,
      transit_days: { domestic: 1, international: 3 },
    },
    FedEx: {
      per_kg: 400,
      per_cbm: 0,
      base_fee: 900,
      transit_days: { domestic: 1, international: 3 },
    },
    Maersk: {
      per_kg: 0,
      per_cbm: 8000,
      base_fee: 25000,
      transit_days: { domestic: 0, international: 25 },
    },
    MSC: {
      per_kg: 0,
      per_cbm: 7500,
      base_fee: 22000,
      transit_days: { domestic: 0, international: 22 },
    },
    'Air India Cargo': {
      per_kg: 250,
      per_cbm: 0,
      base_fee: 500,
      transit_days: { domestic: 1, international: 2 },
    },
  };

  private readonly incoterms: Record<string, string> = {
    EXW: 'Ex Works',
    FOB: 'Free On Board',
    CIF: 'Cost, Insurance & Freight',
    DDP: 'Delivered Duty Paid',
    DAP: 'Delivered At Place',
    FCA: 'Free Carrier',
    CPT: 'Carriage Paid To',
    CIP: 'Carriage & Insurance Paid To',
  };

  constructor(
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Create Shipment
  // ============================================================

  async createShipment(
    orgId: string,
    data: Partial<Shipment> & {
      po_id: string;
      carrier: string;
      tracking_number?: string;
    },
    actorId?: string,
  ): Promise<Shipment> {
    if (!orgId) throw new BadRequestException('Workspace required');
    if (!data?.po_id || !data.carrier)
      throw new BadRequestException('po_id and carrier are required');
    requireUuid(data.po_id, 'po_id');
    const carrier = requireString(data.carrier, 'carrier', { required: true, max: 100 });
    const rate = Object.prototype.hasOwnProperty.call(this.carrierRates, carrier) ? this.carrierRates[carrier] : null;
    const suppliedEstimate = optionalDate(data.estimated_delivery, 'estimated_delivery');
    if (!rate && !suppliedEstimate)
      throw new BadRequestException('An estimated delivery is required for an unlisted carrier');
    if (suppliedEstimate && suppliedEstimate.getTime() <= Date.now())
      throw new BadRequestException('Estimated delivery must be in the future');
    const currency = requireString(data.currency || 'INR', 'currency', { required: true, max: 3 });
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException('Currency must be a three-letter code');

    // A shipment may only reference a purchase order owned by the caller's
    // organisation; otherwise any PO id could be attached to a shipment.
    const po = await this.poRepo.findOne({
      where: { id: data.po_id, organization_id: orgId },
    });
    if (!po) throw new NotFoundException('Purchase order not found');

    const tracking_number = requireString(data.tracking_number, 'tracking_number', { max: 200 }) ||
      this.generateTrackingNumber(carrier);
    if (!/^[A-Za-z0-9_-]+$/.test(tracking_number))
      throw new BadRequestException('Tracking number must contain letters, numbers, hyphens or underscores');
    const originCountry = data.origin_country || 'IN';
    const destinationCountry = data.destination_country || 'IN';
    const isInternational = originCountry !== destinationCountry;
    const transitDays = (rate?.transit_days || {
      domestic: 3,
      international: 7,
    })[isInternational ? 'international' : 'domestic'];
    const estimated_delivery = suppliedEstimate || new Date(Date.now() + transitDays * 86400000);
    const shipment = this.shipmentRepo.create({
      organization_id: orgId,
      po_id: data.po_id,
      tracking_number,
      carrier,
      origin_country: originCountry,
      destination_country: destinationCountry,
      origin_address: data.origin_address,
      destination_address: data.destination_address,
      service_level: data.service_level || 'standard',
      transport_mode: data.transport_mode || 'road',
      weight_kg: requireNumber(data.weight_kg, 'weight_kg', { min: 0, max: 9999999999 }) || 0,
      volume_cbm: requireNumber(data.volume_cbm, 'volume_cbm', { min: 0, max: 9999999999 }) || 0,
      shipping_cost: requireNumber(data.shipping_cost, 'shipping_cost', { min: 0, max: 9999999999 }) || 0,
      currency,
      container_details: data.container_details,
      freight_details: data.freight_details,
      customs: data.customs,
      notes: data.notes,
      status: 'pending',
      estimated_delivery,
      tracking_events: [
        {
          timestamp: new Date(),
          status: 'pending',
          location: data.origin_address || 'Origin warehouse',
          description: 'Shipment created and awaiting pickup',
        },
      ],
    });
    return this.shipmentRepo.manager.transaction(async manager => {
      // Serialize new tracking numbers across application instances. Older
      // duplicate numbers are handled defensively by public lookup.
      if (manager.connection.options.type === 'postgres')
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`shipment-tracking:${tracking_number}`]);
      const repo = manager.getRepository(Shipment);
      if (await repo.findOne({ where: { tracking_number } }))
        throw new BadRequestException('Tracking number is already in use');
      const saved = await repo.save(shipment);
      if (actorId) await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'shipment.create',
        resource_type: 'shipment',
        resource_id: saved.id,
        metadata: {
          po_id: saved.po_id,
          carrier: saved.carrier,
          tracking_number: saved.tracking_number,
        },
      }, manager);
      return saved;
    });
  }

  private generateTrackingNumber(carrier: string): string {
    const prefix = carrier.substring(0, 3).toUpperCase();
    return `${prefix}${randomBytes(12).toString('hex').toUpperCase()}`;
  }

  // ============================================================
  // Get Operations
  // ============================================================

  async getShipments(
    orgId: string,
    filters?: { po_id?: string; status?: string; carrier?: string },
  ): Promise<Shipment[]> {
    if (!orgId) throw new BadRequestException('Workspace required');
    const where: any = { organization_id: orgId };
    if (filters?.po_id) where.po_id = filters.po_id;
    if (filters?.status) where.status = filters.status;
    if (filters?.carrier) where.carrier = filters.carrier;
    return this.shipmentRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async searchShipments(orgId: string, query: {
    page?: string; limit?: string; q?: string; po_id?: string; status?: string; carrier?: string;
  }) {
    if (!orgId) throw new BadRequestException('Workspace required');
    const page = parseBoundedInt(query.page, 1, 1, 100000);
    const limit = parseBoundedInt(query.limit, 25, 1, 100);
    if (query.po_id) requireUuid(query.po_id, 'po_id');
    const q = requireString(query.q, 'q', { max: 200 });
    const qb = this.shipmentRepo.createQueryBuilder('s').where('s.organization_id = :org', { org: orgId });
    if (query.po_id) qb.andWhere('s.po_id = :po', { po: query.po_id });
    if (query.status) qb.andWhere('s.status = :status', { status: query.status });
    if (query.carrier) qb.andWhere('s.carrier = :carrier', { carrier: requireString(query.carrier, 'carrier', { max: 100 }) });
    if (q) {
      const term = `%${q.toLowerCase().replace(/[!%_]/g, '!$&')}%`;
      qb.andWhere("(LOWER(s.tracking_number) LIKE :term ESCAPE '!' OR LOWER(s.carrier) LIKE :term ESCAPE '!')", { term });
    }
    const [items, total] = await qb.orderBy('s.created_at', 'DESC').addOrderBy('s.id', 'DESC')
      .skip((page - 1) * limit).take(limit).getManyAndCount();
    // Workspace totals are independent of the current page and search filters.
    const summary = await this.shipmentRepo.createQueryBuilder('s')
      .select('s.status', 'status').addSelect('s.currency', 'currency')
      .addSelect('COUNT(*)', 'count').addSelect('SUM(s.shipping_cost)', 'cost')
      .where('s.organization_id = :org', { org: orgId })
      .groupBy('s.status').addGroupBy('s.currency').getRawMany();
    return { items, total, page, pages: Math.ceil(total / limit), summary };
  }

  async getShipment(orgId: string, id: string): Promise<Shipment> {
    if (!orgId) throw new BadRequestException('Workspace required');
    const s = await this.shipmentRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!s) throw new NotFoundException('Shipment not found');
    return s;
  }

  async getByTrackingNumber(trackingNumber: string): Promise<Shipment> {
    const matches = await this.shipmentRepo.find({
      where: { tracking_number: trackingNumber },
      take: 2,
    });
    // Legacy carrier numbers are not globally unique. Never disclose an
    // arbitrary workspace's shipment when a number is ambiguous.
    if (matches.length !== 1)
      throw new NotFoundException(
        `Shipment with tracking number ${trackingNumber} not found`,
      );
    return matches[0];
  }

  /**
   * Anonymous tracking endpoint projection. Tracking numbers are semi-public,
   * so never expose tenant ids, PO references, pricing, customs values,
   * street addresses or internal notes.
   */
  async getPublicTracking(trackingNumber: string): Promise<any> {
    const s = await this.getByTrackingNumber(trackingNumber);
    const events = Array.isArray(s.tracking_events) ? s.tracking_events : [];
    return {
      tracking_number: s.tracking_number,
      status: s.status,
      carrier: s.carrier,
      service_level: s.service_level,
      transport_mode: s.transport_mode,
      origin_country: s.origin_country,
      destination_country: s.destination_country,
      shipped_at: s.shipped_at,
      estimated_delivery: s.estimated_delivery,
      actual_delivery: s.actual_delivery,
      tracking_events: events.map((event) => ({
        timestamp: event.timestamp,
        status: event.status,
      })),
    };
  }

  // ============================================================
  // Status & Tracking Events
  // ============================================================

  private readonly ALLOWED_SHIPMENT_TRANSITIONS: Record<string, string[]> = {
    created: ['pending', 'picked_up', 'in_transit', 'lost', 'returned'],
    pending: ['picked_up', 'in_transit', 'lost', 'returned'],
    picked_up: ['in_transit', 'customs', 'lost', 'returned'],
    in_transit: [
      'customs',
      'out_for_delivery',
      'delivered',
      'lost',
      'returned',
    ],
    customs: ['in_transit', 'out_for_delivery', 'lost', 'returned'],
    out_for_delivery: ['delivered', 'lost', 'returned'],
    delivered: ['returned'],
    returned: [],
    lost: [],
  };

  async updateStatus(
    orgId: string,
    id: string,
    status: string,
    location: string,
    description: string,
    actorId?: string,
  ): Promise<Shipment> {
    if (!orgId) throw new BadRequestException('Workspace required');
    return this.shipmentRepo.manager.transaction(manager =>
      this.updateStatusInTransaction(manager, orgId, id, status, location, description, actorId));
  }

  async updateStatusInTransaction(manager: EntityManager, orgId: string, id: string,
    status: string, location: string, description: string, actorId?: string,
    options?: { occurredAt: Date; allowForwardJump: boolean }): Promise<Shipment> {
    const repo = manager.getRepository(Shipment);
    const query = repo.createQueryBuilder('s').where('s.id = :id AND s.organization_id = :org', { id, org: orgId });
    if (manager.connection.options.type === 'postgres') query.setLock('pessimistic_write');
    const s = await query.getOne();
    if (!s) throw new NotFoundException('Shipment not found');
    // Ordered lifecycle: a tracking update must never regress a shipment
    // (delivered → pending) or revive a terminal one. Re-posting the same
    // status is allowed so carriers can append location pings.
    const allowedNext = this.ALLOWED_SHIPMENT_TRANSITIONS[s.status] || [];
    const reachable = (from: string, target: string, seen = new Set<string>()): boolean => {
      if (seen.has(from)) return false;
      seen.add(from);
      return (this.ALLOWED_SHIPMENT_TRANSITIONS[from] || []).some(next => next === target || reachable(next, target, seen));
    };
    if (s.status !== status && !allowedNext.includes(status) &&
      !(options?.allowForwardJump && reachable(s.status, status))) {
      throw new BadRequestException(
        `Cannot transition shipment from '${s.status}' to '${status}'`,
      );
    }
    s.status = status;
    const timestamp = options?.occurredAt || new Date();
    s.tracking_events = [...(s.tracking_events || []), { timestamp, status, location, description }];
    if (status === 'delivered' && !s.actual_delivery) s.actual_delivery = timestamp;
    // Keep the FIRST pickup timestamp; overwriting it on every in_transit
    // ping corrupted carrier-performance averages.
    if ((status === 'picked_up' || status === 'in_transit') && !s.shipped_at)
      s.shipped_at = timestamp;
    await repo.save(s);
    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'shipment.status_update',
        resource_type: 'shipment',
        resource_id: id,
        metadata: { status, location },
      }, manager);
    }
    return s;
  }

  async getTrackingHistory(orgId: string, id: string): Promise<any[]> {
    const s = await this.getShipment(orgId, id);
    return (s.tracking_events as any[]) || [];
  }

  // ============================================================
  // Rate Calculation & Carrier Comparison
  // ============================================================

  calculateRates(data: {
    carrier?: string;
    weight_kg: number;
    volume_cbm: number;
    origin_country: string;
    destination_country: string;
    service_level?: string;
  }): {
    carrier: string;
    estimated_cost: number;
    estimated_transit_days: number;
    service_level: string;
  }[] {
    const isInternational = data.origin_country !== data.destination_country;
    const serviceMultiplier =
      { standard: 1, express: 1.8, overnight: 3, economy: 0.7, freight: 0.5 }[
        data.service_level || 'standard'
      ] || 1;
    const carriers = data.carrier
      ? [data.carrier]
      : Object.keys(this.carrierRates);
    return carriers
      .map((c) => {
        const rate = this.carrierRates[c];
        if (!rate) return null;
        const cost =
          rate.base_fee +
          data.weight_kg * rate.per_kg +
          data.volume_cbm * rate.per_cbm;
        const adjustedCost = cost * serviceMultiplier;
        const transitDays =
          rate.transit_days[isInternational ? 'international' : 'domestic'];
        const adjustedTransit = Math.ceil(transitDays / serviceMultiplier);
        return {
          carrier: c,
          estimated_cost: Math.round(adjustedCost * 100) / 100,
          estimated_transit_days: adjustedTransit,
          service_level: data.service_level || 'standard',
        };
      })
      .filter(Boolean);
  }

  // ============================================================
  // Container & Manifest
  // ============================================================

  async createContainer(
    orgId: string,
    shipmentId: string,
    containerData: {
      container_type:
        | '20ft_std'
        | '40ft_std'
        | '40ft_hc'
        | '20ft_refrigerated'
        | '40ft_refrigerated';
      container_number?: string;
      seal_number?: string;
    },
    actorId?: string,
  ): Promise<Shipment> {
    const s = await this.getShipment(orgId, shipmentId);
    if (s.transport_mode !== 'sea' && s.transport_mode !== 'multimodal') {
      throw new BadRequestException(
        'Containers are only available for sea or multimodal shipments',
      );
    }
    s.container_details = {
      container_type: containerData.container_type,
      container_number: containerData.container_number || `CONT-${Date.now()}`,
      seal_number:
        containerData.seal_number ||
        `SEAL-${Math.random().toString(36).substr(2, 8).toUpperCase()}`,
    };
    await this.shipmentRepo.update(s.id, { container_details: s.container_details });
    return this.getShipment(orgId, s.id);
  }

  async generateManifest(orgId: string, shipmentId: string): Promise<any> {
    const s = await this.getShipment(orgId, shipmentId);
    return {
      manifest_id: `MAN-${s.tracking_number}-${Date.now()}`,
      generated_at: new Date(),
      shipment: {
        tracking_number: s.tracking_number,
        po_id: s.po_id,
        carrier: s.carrier,
        status: s.status,
        origin: { country: s.origin_country, address: s.origin_address },
        destination: {
          country: s.destination_country,
          address: s.destination_address,
        },
        weight_kg: s.weight_kg,
        volume_cbm: s.volume_cbm,
        transport_mode: s.transport_mode,
      },
      container: s.container_details,
      freight: s.freight_details,
      customs: s.customs,
      events: s.tracking_events,
    };
  }

  // ============================================================
  // Freight & Customs
  // ============================================================

  async setFreightDetails(
    orgId: string,
    shipmentId: string,
    freight: {
      incoterm: string;
      bl_number: string;
      vessel_name?: string;
      voyage_number?: string;
      flight_number?: string;
    },
    actorId?: string,
  ): Promise<Shipment> {
    if (!freight || !this.incoterms[freight.incoterm])
      throw new BadRequestException(
        `Invalid incoterm. Must be one of: ${Object.keys(this.incoterms).join(', ')}`,
      );
    const s = await this.getShipment(orgId, shipmentId);
    s.freight_details = freight;
    await this.shipmentRepo.update(s.id, { freight_details: s.freight_details });
    return this.getShipment(orgId, s.id);
  }

  async setCustomsInfo(
    orgId: string,
    shipmentId: string,
    customs: {
      hs_code: string;
      declared_value: number;
      duty_paid: number;
      cleared_at?: Date;
    },
  ): Promise<Shipment> {
    const s = await this.getShipment(orgId, shipmentId);
    s.customs = customs;
    await this.shipmentRepo.update(s.id, { customs: s.customs });
    return this.getShipment(orgId, s.id);
  }

  // ============================================================
  // Returns
  // ============================================================

  async initiateReturn(
    orgId: string,
    shipmentId: string,
    reason: string,
    actorId?: string,
  ): Promise<Shipment> {
    const s = await this.getShipment(orgId, shipmentId);
    if (s.status !== 'delivered')
      throw new BadRequestException('Only delivered shipments can be returned');
    return this.updateStatus(
      orgId,
      shipmentId,
      'returned',
      s.destination_address || 'Destination',
      `Return initiated: ${reason}`,
      actorId,
    );
  }

  // ============================================================
  // Analytics & Reports
  // ============================================================

  async getCarrierPerformance(orgId: string, days: number = 90): Promise<any> {
    const since = new Date(Date.now() - days * 86400000);
    const shipments = await this.shipmentRepo
      .createQueryBuilder('s')
      .where('s.organization_id = :orgId', { orgId })
      .andWhere('s.created_at >= :since', { since: since.toISOString() })
      .getMany();
    const byCarrier: Record<
      string,
      {
        total: number;
        delivered: number;
        in_transit: number;
        returned: number;
        avg_delivery_days: number;
        total_cost: number;
        total_delivery_days?: number;
        delivery_count?: number;
      }
    > = {};
    for (const s of shipments) {
      if (!byCarrier[s.carrier])
        byCarrier[s.carrier] = {
          total: 0,
          delivered: 0,
          in_transit: 0,
          returned: 0,
          avg_delivery_days: 0,
          total_cost: 0,
        };
      byCarrier[s.carrier].total++;
      if (s.status === 'delivered') byCarrier[s.carrier].delivered++;
      if (s.status === 'in_transit' || s.status === 'out_for_delivery')
        byCarrier[s.carrier].in_transit++;
      if (s.status === 'returned') byCarrier[s.carrier].returned++;
      byCarrier[s.carrier].total_cost += Number(s.shipping_cost || 0);
      if (s.shipped_at && s.actual_delivery) {
        const days =
          (new Date(s.actual_delivery).getTime() -
            new Date(s.shipped_at).getTime()) /
          86400000;
        byCarrier[s.carrier].total_delivery_days =
          (byCarrier[s.carrier].total_delivery_days || 0) + days;
        byCarrier[s.carrier].delivery_count =
          (byCarrier[s.carrier].delivery_count || 0) + 1;
      }
    }
    for (const key of Object.keys(byCarrier)) {
      const c = byCarrier[key];
      c.avg_delivery_days =
        c.delivery_count > 0
          ? Math.round((c.total_delivery_days / c.delivery_count) * 100) / 100
          : 0;
      delete c.total_delivery_days;
      delete c.delivery_count;
    }
    return {
      by_carrier: byCarrier,
      total_shipments: shipments.length,
      period_days: days,
    };
  }

  async getExpeditedShippingQuote(
    orgId: string,
    id: string,
    newServiceLevel: 'express' | 'overnight',
  ): Promise<{
    current_cost: number;
    expedited_cost: number;
    additional_cost: number;
    estimated_transit_days: number;
  }> {
    const s = await this.getShipment(orgId, id);
    const rates = this.calculateRates({
      carrier: s.carrier,
      weight_kg: s.weight_kg,
      volume_cbm: s.volume_cbm,
      origin_country: s.origin_country,
      destination_country: s.destination_country,
      service_level: newServiceLevel,
    });
    const newRate = rates[0];
    if (!newRate) {
      throw new BadRequestException(
        `No rates available for carrier '${s.carrier}'. Supported carriers: ${this.listCarriers().join(', ')}`,
      );
    }
    return {
      current_cost: s.shipping_cost,
      expedited_cost: newRate.estimated_cost,
      additional_cost: newRate.estimated_cost - s.shipping_cost,
      estimated_transit_days: newRate.estimated_transit_days,
    };
  }

  listCarriers(): string[] {
    return Object.keys(this.carrierRates);
  }

  listIncoterms(): Array<{ code: string; full_name: string }> {
    return Object.entries(this.incoterms).map(([code, full_name]) => ({
      code,
      full_name,
    }));
  }
}
