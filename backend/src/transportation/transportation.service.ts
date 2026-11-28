import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Carrier,
  CarrierType,
  CarrierStatus,
  CarrierRating,
  CarrierLane,
  CarrierRate,
  CarrierPerformance,
  CarrierDocument,
} from './entities/carrier.entity';
import {
  Shipment,
  ShipmentMode,
  ShipmentStatus,
  ShipmentPriority,
  EquipmentType,
  ShipmentStop,
  ShipmentEvent,
  ShipmentDocument,
  Tender,
  TenderStatus,
  TenderBid,
} from './entities/shipment.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment as ProcurementShipment } from '../procurement/entities/shipment.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface CreateCarrierDto {
  carrier_code: string;
  name: string;
  description?: string;
  carrier_type: CarrierType;
  scac_code?: string;
  docket_number?: string;
  mc_number?: string;
  dot_number?: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  phone?: string;
  email?: string;
  website?: string;
  primary_contact_id?: string;
  contact_persons?: Record<string, any>;
  equipment_types?: string[];
  service_areas?: Record<string, any>;
  lanes_served?: Record<string, any>;
  capabilities?: Record<string, any>;
  certifications?: Record<string, any>;
  insurance_info?: Record<string, any>;
  payment_terms?: Record<string, any>;
  account_manager_id?: string;
}

export interface CreateShipmentDto {
  shipment_mode: ShipmentMode;
  priority?: ShipmentPriority;
  equipment_type?: EquipmentType;
  carrier_id?: string;
  origin_name: string;
  origin_address_line1?: string;
  origin_address_line2?: string;
  origin_city?: string;
  origin_state_province?: string;
  origin_postal_code?: string;
  origin_country?: string;
  origin_contact_name?: string;
  origin_contact_phone?: string;
  origin_latitude?: number;
  origin_longitude?: number;
  destination_name: string;
  destination_address_line1?: string;
  destination_address_line2?: string;
  destination_city?: string;
  destination_state_province?: string;
  destination_postal_code?: string;
  destination_country?: string;
  destination_contact_name?: string;
  destination_contact_phone?: string;
  destination_latitude?: number;
  destination_longitude?: number;
  pickup_date?: Date;
  pickup_window_start?: Date;
  pickup_window_end?: Date;
  delivery_date?: Date;
  delivery_window_start?: Date;
  delivery_window_end?: Date;
  weight?: number;
  weight_uom?: string;
  volume?: number;
  volume_uom?: string;
  piece_count?: number;
  nmfc_class?: string;
  is_hazardous?: boolean;
  hazardous_class?: string;
  un_number?: string;
  quoted_rate?: number;
  negotiated_rate?: number;
  currency?: string;
  procurement_shipment_id?: string;
  purchase_order_id?: string;
  origin_warehouse_id?: string;
  destination_warehouse_id?: string;
  assigned_dispatcher_id?: string;
  special_instructions?: string;
  notes?: string;
  reference_numbers?: Record<string, any>;
  stops?: CreateShipmentStopDto[];
}

export interface CreateShipmentStopDto {
  sequence: number;
  stop_type: string;
  location_name: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  contact_name?: string;
  contact_phone?: string;
  latitude?: number;
  longitude?: number;
  scheduled_arrival?: Date;
  scheduled_departure?: Date;
  appointment_window_start?: Date;
  appointment_window_end?: Date;
}

export interface CreateTenderDto {
  shipment_id: string;
  carrier_id?: string;
  response_deadline?: Date;
  shipper_budget?: number;
  evaluation_criteria?: Record<string, any>;
  notes?: string;
  carrier_ids?: string[];
}

@Injectable()
export class TransportationService {
  private readonly logger = new Logger(TransportationService.name);

  constructor(
    @InjectRepository(Carrier)
    private readonly carrierRepo: Repository<Carrier>,
    @InjectRepository(CarrierLane)
    private readonly carrierLaneRepo: Repository<CarrierLane>,
    @InjectRepository(CarrierRate)
    private readonly carrierRateRepo: Repository<CarrierRate>,
    @InjectRepository(CarrierPerformance)
    private readonly carrierPerformanceRepo: Repository<CarrierPerformance>,
    @InjectRepository(CarrierDocument)
    private readonly carrierDocumentRepo: Repository<CarrierDocument>,
    @InjectRepository(Shipment)
    private readonly shipmentRepo: Repository<Shipment>,
    @InjectRepository(ShipmentStop)
    private readonly shipmentStopRepo: Repository<ShipmentStop>,
    @InjectRepository(ShipmentEvent)
    private readonly shipmentEventRepo: Repository<ShipmentEvent>,
    @InjectRepository(ShipmentDocument)
    private readonly shipmentDocumentRepo: Repository<ShipmentDocument>,
    @InjectRepository(Tender)
    private readonly tenderRepo: Repository<Tender>,
    @InjectRepository(TenderBid)
    private readonly tenderBidRepo: Repository<TenderBid>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepo: Repository<Warehouse>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(ProcurementShipment)
    private readonly procurementShipmentRepo: Repository<ProcurementShipment>,
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== CARRIER MANAGEMENT ====================

  async createCarrier(organizationId: string, userId: string, dto: CreateCarrierDto): Promise<Carrier> {
    // Validate organization
    const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    // Check for duplicate carrier code
    const existingCode = await this.carrierRepo.findOne({
      where: { carrier_code: dto.carrier_code, organization_id: organizationId },
    });
    if (existingCode) {
      throw new BadRequestException('Carrier with this code already exists');
    }

    // Check for duplicate SCAC if provided
    if (dto.scac_code) {
      const existingScac = await this.carrierRepo.findOne({
        where: { scac_code: dto.scac_code },
      });
      if (existingScac) {
        throw new BadRequestException('Carrier with this SCAC code already exists');
      }
    }

    // Validate primary contact if provided
    if (dto.primary_contact_id) {
      const contact = await this.userRepo.findOne({ where: { id: dto.primary_contact_id } });
      if (!contact) {
        throw new NotFoundException('Primary contact not found');
      }
    }

    // Validate account manager if provided
    if (dto.account_manager_id) {
      const manager = await this.userRepo.findOne({ where: { id: dto.account_manager_id } });
      if (!manager) {
        throw new NotFoundException('Account manager not found');
      }
    }

    const carrier = this.carrierRepo.create({
      ...dto,
      organization_id: organizationId,
    });

    const saved = await this.carrierRepo.save(carrier);

    // Emit event
    this.eventEmitter.emit('transportation.carrier.created', {
      carrier: saved,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'carrier',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    return saved;
  }

  async getCarrier(organizationId: string, id: string): Promise<Carrier> {
    const carrier = await this.carrierRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['primary_contact', 'account_manager', 'lanes', 'rates', 'performance_history', 'documents'],
    });

    if (!carrier) {
      throw new NotFoundException('Carrier not found');
    }

    return carrier;
  }

  async getCarriers(
    organizationId: string,
    filters: {
      status?: CarrierStatus;
      carrier_type?: CarrierType;
      rating?: CarrierRating;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: Carrier[]; total: number; page: number; limit: number }> {
    const { status, carrier_type, rating, page = 1, limit = 20 } = filters;

    const query = this.carrierRepo.createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('c.primary_contact', 'primary_contact')
      .leftJoinAndSelect('c.account_manager', 'account_manager');

    if (status) query.andWhere('c.status = :status', { status });
    if (carrier_type) query.andWhere('c.carrier_type = :carrier_type', { carrier_type });
    if (rating) query.andWhere('c.rating = :rating', { rating });

    query.orderBy('c.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, page, limit };
  }

  async updateCarrierStatus(
    organizationId: string,
    id: string,
    status: CarrierStatus,
    userId: string,
  ): Promise<Carrier> {
    const carrier = await this.getCarrier(organizationId, id);
    const oldStatus = carrier.status;
    carrier.status = status;

    const updated = await this.carrierRepo.save(carrier);

    // Emit event
    this.eventEmitter.emit('transportation.carrier.status_changed', {
      carrier: updated,
      oldStatus,
      newStatus: status,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'UPDATE',
      resource_type: 'carrier',
      resource_id: id,
      metadata: { old_values: { status: oldStatus }, new_values: { status } },
    });

    return updated;
  }

  async addCarrierLane(
    organizationId: string,
    carrierId: string,
    userId: string,
    dto: {
      origin_region: string;
      destination_region: string;
      origin_postal_code?: string;
      destination_postal_code?: string;
      distance_miles?: number;
      transit_time_days?: number;
      base_rate?: number;
      fuel_surcharge_percentage?: number;
      accessorial_charges?: number;
      rate_details?: Record<string, any>;
      effective_date?: Date;
      expiration_date?: Date;
    },
  ): Promise<CarrierLane> {
    const carrier = await this.getCarrier(organizationId, carrierId);

    const lane = this.carrierLaneRepo.create({
      carrier_id: carrierId,
      organization_id: organizationId,
      ...dto,
    });

    const saved = await this.carrierLaneRepo.save(lane);

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'carrier_lane',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    return saved;
  }

  async addCarrierRate(
    organizationId: string,
    carrierId: string,
    userId: string,
    dto: {
      lane_id?: string;
      rate_name: string;
      rate_type: string;
      base_rate: number;
      minimum_charge?: number;
      maximum_charge?: number;
      tier_rates?: Record<string, any>;
      fuel_surcharge_percentage?: number;
      accessorials?: Record<string, any>;
      currency?: string;
      effective_date: Date;
      expiration_date?: Date;
    },
  ): Promise<CarrierRate> {
    const carrier = await this.getCarrier(organizationId, carrierId);

    const rate = this.carrierRateRepo.create({
      carrier_id: carrierId,
      organization_id: organizationId,
      ...dto,
    });

    const saved = await this.carrierRateRepo.save(rate);

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'carrier_rate',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    return saved;
  }

  async uploadCarrierDocument(
    organizationId: string,
    carrierId: string,
    userId: string,
    dto: {
      document_type: string;
      document_name: string;
      file_path: string;
      description?: string;
      issue_date?: Date;
      expiration_date?: Date;
    },
  ): Promise<CarrierDocument> {
    const carrier = await this.getCarrier(organizationId, carrierId);

    const document = this.carrierDocumentRepo.create({
      carrier_id: carrierId,
      organization_id: organizationId,
      ...dto,
    });

    const saved = await this.carrierDocumentRepo.save(document);

    // Check if document expiration affects carrier status
    if (dto.expiration_date && new Date(dto.expiration_date) < new Date()) {
      // Could trigger notification or status change
    }

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'carrier_document',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    return saved;
  }

  // ==================== SHIPMENT MANAGEMENT ====================

  async createShipment(organizationId: string, userId: string, dto: CreateShipmentDto): Promise<Shipment> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Validate organization
      const organization = await this.organizationRepo.findOne({ where: { id: organizationId } });
      if (!organization) {
        throw new NotFoundException('Organization not found');
      }

      // Validate carrier if provided
      if (dto.carrier_id) {
        const carrier = await this.carrierRepo.findOne({ where: { id: dto.carrier_id, organization_id: organizationId } });
        if (!carrier) {
          throw new NotFoundException('Carrier not found');
        }
      }

      // Validate warehouses if provided
      if (dto.origin_warehouse_id) {
        const wh = await this.warehouseRepo.findOne({ where: { id: dto.origin_warehouse_id, organization_id: organizationId } });
        if (!wh) {
          throw new NotFoundException('Origin warehouse not found');
        }
      }

      if (dto.destination_warehouse_id) {
        const wh = await this.warehouseRepo.findOne({ where: { id: dto.destination_warehouse_id, organization_id: organizationId } });
        if (!wh) {
          throw new NotFoundException('Destination warehouse not found');
        }
      }

      // Validate PO if provided
      if (dto.purchase_order_id) {
        const po = await this.poRepo.findOne({ where: { id: dto.purchase_order_id, organization_id: organizationId } });
        if (!po) {
          throw new NotFoundException('Purchase Order not found');
        }
      }

      // Validate procurement shipment if provided
      if (dto.procurement_shipment_id) {
        const ps = await this.procurementShipmentRepo.findOne({ where: { id: dto.procurement_shipment_id, organization_id: organizationId } });
        if (!ps) {
          throw new NotFoundException('Procurement Shipment not found');
        }
      }

      // Validate dispatcher if provided
      if (dto.assigned_dispatcher_id) {
        const dispatcher = await this.userRepo.findOne({ where: { id: dto.assigned_dispatcher_id } });
        if (!dispatcher) {
          throw new NotFoundException('Dispatcher not found');
        }
      }

      // Generate shipment number
      const shipmentNumber = await this.generateShipmentNumber(organizationId);

      // Calculate distance if coordinates provided
      let distance = dto.weight || 0; // placeholder
      if (dto.origin_latitude && dto.origin_longitude && dto.destination_latitude && dto.destination_longitude) {
        distance = this.calculateDistance(
          dto.origin_latitude,
          dto.origin_longitude,
          dto.destination_latitude,
          dto.destination_longitude,
        );
      }

      const shipment = this.shipmentRepo.create({
        shipment_number: shipmentNumber,
        shipment_mode: dto.shipment_mode,
        priority: dto.priority || ShipmentPriority.STANDARD,
        equipment_type: dto.equipment_type,
        carrier_id: dto.carrier_id,
        origin_name: dto.origin_name,
        origin_address_line1: dto.origin_address_line1,
        origin_address_line2: dto.origin_address_line2,
        origin_city: dto.origin_city,
        origin_state_province: dto.origin_state_province,
        origin_postal_code: dto.origin_postal_code,
        origin_country: dto.origin_country,
        origin_contact_name: dto.origin_contact_name,
        origin_contact_phone: dto.origin_contact_phone,
        origin_latitude: dto.origin_latitude,
        origin_longitude: dto.origin_longitude,
        destination_name: dto.destination_name,
        destination_address_line1: dto.destination_address_line1,
        destination_address_line2: dto.destination_address_line2,
        destination_city: dto.destination_city,
        destination_state_province: dto.destination_state_province,
        destination_postal_code: dto.destination_postal_code,
        destination_country: dto.destination_country,
        destination_contact_name: dto.destination_contact_name,
        destination_contact_phone: dto.destination_contact_phone,
        destination_latitude: dto.destination_latitude,
        destination_longitude: dto.destination_longitude,
        pickup_date: dto.pickup_date,
        pickup_window_start: dto.pickup_window_start,
        pickup_window_end: dto.pickup_window_end,
        delivery_date: dto.delivery_date,
        delivery_window_start: dto.delivery_window_start,
        delivery_window_end: dto.delivery_window_end,
        weight: dto.weight || 0,
        weight_uom: dto.weight_uom || 'LBS',
        volume: dto.volume || 0,
        volume_uom: dto.volume_uom || 'CFT',
        piece_count: dto.piece_count || 1,
        nmfc_class: dto.nmfc_class,
        is_hazardous: dto.is_hazardous || false,
        hazardous_class: dto.hazardous_class,
        un_number: dto.un_number,
        distance_miles: distance,
        quoted_rate: dto.quoted_rate || 0,
        negotiated_rate: dto.negotiated_rate || 0,
        currency: dto.currency || 'USD',
        procurement_shipment_id: dto.procurement_shipment_id,
        purchase_order_id: dto.purchase_order_id,
        origin_warehouse_id: dto.origin_warehouse_id,
        destination_warehouse_id: dto.destination_warehouse_id,
        assigned_dispatcher_id: dto.assigned_dispatcher_id,
        created_by_id: userId,
        special_instructions: dto.special_instructions,
        notes: dto.notes,
        reference_numbers: dto.reference_numbers,
        organization_id: organizationId,
      });

      const savedShipment = await queryRunner.manager.save(shipment);

      // Create stops if provided
      if (dto.stops?.length) {
        const stops = dto.stops.map(stop => this.shipmentStopRepo.create({
          shipment_id: savedShipment.id,
          organization_id: organizationId,
          ...stop,
        }));
        await queryRunner.manager.save(stops);
      }

      // Create initial event
      const event = this.shipmentEventRepo.create({
        shipment_id: savedShipment.id,
        event_type: 'CREATED',
        event_date: new Date(),
        description: 'Shipment created',
        reported_by_id: userId,
        organization_id: organizationId,
      });
      await queryRunner.manager.save(event);

      await queryRunner.commitTransaction();

      // Emit event
      this.eventEmitter.emit('transportation.shipment.created', {
        shipment: savedShipment,
        userId,
        organizationId,
      });

      // Audit
      await this.auditService.log({
        organization_id: organizationId,
        actor_user_id: userId,
        action: 'CREATE',
        resource_type: 'shipment',
        resource_id: savedShipment.id,
        metadata: { new_values: savedShipment },
      });

      // Notify dispatcher
      if (dto.assigned_dispatcher_id) {
        await this.notificationsService.send({
          userId: dto.assigned_dispatcher_id,
          channel: 'in_app',
          title: 'New Shipment Assigned',
          message: `Shipment ${shipmentNumber} has been assigned to you`,
          type: 'INFO',
          metadata: { entity_type: 'Shipment', entity_id: savedShipment.id },
        });
      }

      return savedShipment;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async generateShipmentNumber(organizationId: string): Promise<string> {
    const prefix = 'SHP';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.shipmentRepo.count({
      where: {
        organization_id: organizationId,
        shipment_number: `${prefix}-${dateStr}-%`,
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    // Haversine formula
    const R = 3959; // Earth radius in miles
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  async getShipment(organizationId: string, id: string): Promise<Shipment> {
    const shipment = await this.shipmentRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: [
        'carrier',
        'backup_carrier',
        'procurement_shipment',
        'purchase_order',
        'origin_warehouse',
        'destination_warehouse',
        'assigned_dispatcher',
        'created_by',
        'stops',
        'events',
        'documents',
      ],
    });

    if (!shipment) {
      throw new NotFoundException('Shipment not found');
    }

    return shipment;
  }

  async getShipments(
    organizationId: string,
    filters: {
      status?: ShipmentStatus;
      shipment_mode?: ShipmentMode;
      priority?: ShipmentPriority;
      carrier_id?: string;
      origin_warehouse_id?: string;
      destination_warehouse_id?: string;
      assigned_dispatcher_id?: string;
      pickup_date_from?: Date;
      pickup_date_to?: Date;
      delivery_date_from?: Date;
      delivery_date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: Shipment[]; total: number; page: number; limit: number }> {
    const {
      status,
      shipment_mode,
      priority,
      carrier_id,
      origin_warehouse_id,
      destination_warehouse_id,
      assigned_dispatcher_id,
      pickup_date_from,
      pickup_date_to,
      delivery_date_from,
      delivery_date_to,
      page = 1,
      limit = 20,
    } = filters;

    const query = this.shipmentRepo.createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('s.carrier', 'carrier')
      .leftJoinAndSelect('s.origin_warehouse', 'origin_warehouse')
      .leftJoinAndSelect('s.destination_warehouse', 'destination_warehouse')
      .leftJoinAndSelect('s.assigned_dispatcher', 'assigned_dispatcher');

    if (status) query.andWhere('s.status = :status', { status });
    if (shipment_mode) query.andWhere('s.shipment_mode = :shipment_mode', { shipment_mode });
    if (priority) query.andWhere('s.priority = :priority', { priority });
    if (carrier_id) query.andWhere('s.carrier_id = :carrier_id', { carrier_id });
    if (origin_warehouse_id) query.andWhere('s.origin_warehouse_id = :origin_warehouse_id', { origin_warehouse_id });
    if (destination_warehouse_id) query.andWhere('s.destination_warehouse_id = :destination_warehouse_id', { destination_warehouse_id });
    if (assigned_dispatcher_id) query.andWhere('s.assigned_dispatcher_id = :assigned_dispatcher_id', { assigned_dispatcher_id });
    if (pickup_date_from) query.andWhere('s.pickup_date >= :pickup_date_from', { pickup_date_from });
    if (pickup_date_to) query.andWhere('s.pickup_date <= :pickup_date_to', { pickup_date_to });
    if (delivery_date_from) query.andWhere('s.delivery_date >= :delivery_date_from', { delivery_date_from });
    if (delivery_date_to) query.andWhere('s.delivery_date <= :delivery_date_to', { delivery_date_to });

    query.orderBy('s.pickup_date', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();

    return { data, total, page, limit };
  }

  async updateShipmentStatus(
    organizationId: string,
    id: string,
    status: ShipmentStatus,
    userId: string,
    notes?: string,
    location?: { latitude: number; longitude: number; location_name: string },
  ): Promise<Shipment> {
    const shipment = await this.getShipment(organizationId, id);

    const oldStatus = shipment.status;
    const validTransitions = this.getValidShipmentStatusTransitions(oldStatus);

    if (!validTransitions.includes(status)) {
      throw new BadRequestException(`Invalid status transition from ${oldStatus} to ${status}`);
    }

    shipment.status = status;
    shipment.notes = notes ? `${shipment.notes || ''}\n[${new Date().toISOString()}] ${userId}: ${notes}` : shipment.notes;

    const now = new Date();
    switch (status) {
      case ShipmentStatus.PICKED_UP:
        shipment.actual_pickup_date = now;
        break;
      case ShipmentStatus.DELIVERED:
        shipment.actual_delivery_date = now;
        break;
    }

    const updated = await this.shipmentRepo.save(shipment);

    // Create event
    const event = this.shipmentEventRepo.create({
      shipment_id: id,
      event_type: status.toUpperCase(),
      event_date: now,
      description: `Status changed from ${oldStatus} to ${status}`,
      details: notes,
      latitude: location?.latitude,
      longitude: location?.longitude,
      location_name: location?.location_name,
      reported_by_id: userId,
      organization_id: organizationId,
    });
    await this.shipmentEventRepo.save(event);

    // Emit event
    this.eventEmitter.emit('transportation.shipment.status_changed', {
      shipment: updated,
      oldStatus,
      newStatus: status,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'UPDATE',
      resource_type: 'shipment',
      resource_id: id,
      metadata: { old_values: { status: oldStatus }, new_values: { status } },
    });

    // Notify dispatcher
    if (shipment.assigned_dispatcher_id) {
      await this.notificationsService.send({
        userId: shipment.assigned_dispatcher_id,
        channel: 'in_app',
        title: `Shipment ${shipment.shipment_number} Status Updated`,
        message: `Status changed from ${oldStatus} to ${status}`,
        type: 'INFO',
        metadata: { entity_type: 'Shipment', entity_id: id },
      });
    }

    return updated;
  }

  private getValidShipmentStatusTransitions(currentStatus: ShipmentStatus): ShipmentStatus[] {
    const transitions: Record<ShipmentStatus, ShipmentStatus[]> = {
      [ShipmentStatus.DRAFT]: [ShipmentStatus.PLANNED, ShipmentStatus.CANCELLED],
      [ShipmentStatus.PLANNED]: [ShipmentStatus.TENDERED, ShipmentStatus.SCHEDULED, ShipmentStatus.DRAFT, ShipmentStatus.CANCELLED],
      [ShipmentStatus.TENDERED]: [ShipmentStatus.AWARDED, ShipmentStatus.PLANNED, ShipmentStatus.CANCELLED],
      [ShipmentStatus.AWARDED]: [ShipmentStatus.SCHEDULED, ShipmentStatus.TENDERED, ShipmentStatus.CANCELLED],
      [ShipmentStatus.SCHEDULED]: [ShipmentStatus.PICKED_UP, ShipmentStatus.AWARDED, ShipmentStatus.CANCELLED],
      [ShipmentStatus.PICKED_UP]: [ShipmentStatus.IN_TRANSIT, ShipmentStatus.SCHEDULED, ShipmentStatus.EXCEPTION],
      [ShipmentStatus.IN_TRANSIT]: [ShipmentStatus.DELIVERED, ShipmentStatus.EXCEPTION, ShipmentStatus.PICKED_UP],
      [ShipmentStatus.DELIVERED]: [ShipmentStatus.COMPLETED, ShipmentStatus.EXCEPTION],
      [ShipmentStatus.COMPLETED]: [],
      [ShipmentStatus.CANCELLED]: [],
      [ShipmentStatus.EXCEPTION]: [ShipmentStatus.IN_TRANSIT, ShipmentStatus.SCHEDULED, ShipmentStatus.CANCELLED],
    };
    return transitions[currentStatus] || [];
  }

  async addShipmentEvent(
    organizationId: string,
    shipmentId: string,
    userId: string,
    dto: {
      event_type: string;
      description: string;
      details?: string;
      latitude?: number;
      longitude?: number;
      location_name?: string;
      event_date?: Date;
    },
  ): Promise<ShipmentEvent> {
    const shipment = await this.getShipment(organizationId, shipmentId);

    const event = this.shipmentEventRepo.create({
      shipment_id: shipmentId,
      event_type: dto.event_type,
      event_date: dto.event_date || new Date(),
      description: dto.description,
      details: dto.details,
      latitude: dto.latitude,
      longitude: dto.longitude,
      location_name: dto.location_name,
      reported_by_id: userId,
      organization_id: organizationId,
    });

    const saved = await this.shipmentEventRepo.save(event);

    // Emit event
    this.eventEmitter.emit('transportation.shipment.event_added', {
      event: saved,
      shipment,
      userId,
      organizationId,
    });

    return saved;
  }

  async uploadShipmentDocument(
    organizationId: string,
    shipmentId: string,
    userId: string,
    dto: {
      document_type: string;
      document_name: string;
      file_path: string;
      description?: string;
    },
  ): Promise<ShipmentDocument> {
    const shipment = await this.getShipment(organizationId, shipmentId);

    const document = this.shipmentDocumentRepo.create({
      shipment_id: shipmentId,
      organization_id: organizationId,
      uploaded_by_id: userId,
      ...dto,
    });

    const saved = await this.shipmentDocumentRepo.save(document);

    // Create event
    await this.addShipmentEvent(organizationId, shipmentId, userId, {
      event_type: 'DOCUMENT_UPLOADED',
      description: `Document uploaded: ${dto.document_name}`,
      details: `Type: ${dto.document_type}`,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'shipment_document',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    return saved;
  }

  // ==================== TENDER MANAGEMENT ====================

  async createTender(organizationId: string, userId: string, dto: CreateTenderDto): Promise<Tender> {
    const shipment = await this.getShipment(organizationId, dto.shipment_id);

    if (shipment.status !== ShipmentStatus.PLANNED && shipment.status !== ShipmentStatus.TENDERED) {
      throw new BadRequestException('Shipment must be in planned or tendered status to create tender');
    }

    const tenderNumber = await this.generateTenderNumber(organizationId);

    const tender = this.tenderRepo.create({
      tender_number: tenderNumber,
      shipment_id: dto.shipment_id,
      carrier_id: dto.carrier_id,
      response_deadline: dto.response_deadline,
      shipper_budget: dto.shipper_budget || 0,
      evaluation_criteria: dto.evaluation_criteria,
      notes: dto.notes,
      created_by_id: userId,
      organization_id: organizationId,
    });

    const saved = await this.tenderRepo.save(tender);

    // If carrier_ids provided, create tender invitations
    if (dto.carrier_ids?.length) {
      for (const carrierId of dto.carrier_ids) {
        // In a real implementation, this would send notifications to carriers
        // For now, we'll just log it
      }
    }

    // Update shipment status
    shipment.status = ShipmentStatus.TENDERED;
    await this.shipmentRepo.save(shipment);

    // Create event
    await this.addShipmentEvent(organizationId, dto.shipment_id, userId, {
      event_type: 'TENDERED',
      description: `Tender ${tenderNumber} created`,
    });

    // Emit event
    this.eventEmitter.emit('transportation.tender.created', {
      tender: saved,
      shipment,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'CREATE',
      resource_type: 'tender',
      resource_id: saved.id,
      metadata: { new_values: saved },
    });

    return saved;
  }

  private async generateTenderNumber(organizationId: string): Promise<string> {
    const prefix = 'TND';
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await this.tenderRepo.count({
      where: {
        organization_id: organizationId,
        tender_number: `${prefix}-${dateStr}-%`,
      },
    });
    return `${prefix}-${dateStr}-${String(count + 1).padStart(4, '0')}`;
  }

  async submitBid(
    organizationId: string,
    tenderId: string,
    carrierId: string,
    userId: string,
    dto: {
      bid_amount: number;
      transit_time_hours: number;
      rate_breakdown?: Record<string, any>;
      terms_conditions?: Record<string, any>;
      notes?: string;
    },
  ): Promise<TenderBid> {
    const tender = await this.tenderRepo.findOne({
      where: { id: tenderId, organization_id: organizationId },
    });

    if (!tender) {
      throw new NotFoundException('Tender not found');
    }

    if (tender.status !== TenderStatus.PUBLISHED && tender.status !== TenderStatus.BIDDING) {
      throw new BadRequestException('Tender is not accepting bids');
    }

    if (tender.response_deadline && new Date() > new Date(tender.response_deadline)) {
      throw new BadRequestException('Tender response deadline has passed');
    }

    // Check if carrier already bid
    const existingBid = await this.tenderBidRepo.findOne({
      where: { tender_id: tenderId, carrier_id: carrierId },
    });

    if (existingBid) {
      throw new BadRequestException('Carrier has already submitted a bid for this tender');
    }

    const bid = this.tenderBidRepo.create({
      tender_id: tenderId,
      carrier_id: carrierId,
      bid_amount: dto.bid_amount,
      transit_time_hours: dto.transit_time_hours,
      rate_breakdown: dto.rate_breakdown,
      terms_conditions: dto.terms_conditions,
      notes: dto.notes,
      submitted_by_id: userId,
      submitted_at: new Date(),
      status: 'SUBMITTED',
      organization_id: organizationId,
    });

    const saved = await this.tenderBidRepo.save(bid);

    // Update tender bid count
    tender.bid_count += 1;
    await this.tenderRepo.save(tender);

    // Emit event
    this.eventEmitter.emit('transportation.tender.bid_submitted', {
      bid: saved,
      tender,
      userId,
      organizationId,
    });

    return saved;
  }

  async awardTender(
    organizationId: string,
    tenderId: string,
    userId: string,
    dto: {
      carrier_id: string;
      awarded_rate: number;
      notes?: string;
    },
  ): Promise<Tender> {
    const tender = await this.tenderRepo.findOne({
      where: { id: tenderId, organization_id: organizationId },
      relations: ['shipment'],
    });

    if (!tender) {
      throw new NotFoundException('Tender not found');
    }

    if (tender.status === TenderStatus.AWARDED) {
      throw new BadRequestException('Tender has already been awarded');
    }

    // Validate carrier
    const carrier = await this.carrierRepo.findOne({
      where: { id: dto.carrier_id, organization_id: organizationId },
    });

    if (!carrier) {
      throw new NotFoundException('Carrier not found');
    }

    tender.status = TenderStatus.AWARDED;
    tender.carrier_id = dto.carrier_id;
    tender.awarded_rate = dto.awarded_rate;
    tender.awarded_date = new Date();
    tender.awarded_by_id = userId;
    tender.notes = dto.notes ? `${tender.notes || ''}\n[${new Date().toISOString()}] ${userId}: ${dto.notes}` : tender.notes;

    // Calculate savings
    if (tender.shipper_budget > 0) {
      tender.savings = tender.shipper_budget - dto.awarded_rate;
    }

    // Update winning bid
    await this.tenderBidRepo.update(
      { tender_id: tenderId, carrier_id: dto.carrier_id },
      { status: 'ACCEPTED', responded_at: new Date() },
    );

    // Reject other bids
    await this.tenderBidRepo.update(
      { tender_id: tenderId, carrier_id: In([dto.carrier_id]) },
      { status: 'REJECTED', responded_at: new Date() },
    );

    const updated = await this.tenderRepo.save(tender);

    // Update shipment
    const shipment = await this.getShipment(organizationId, tender.shipment_id);
    shipment.status = ShipmentStatus.AWARDED;
    shipment.carrier_id = dto.carrier_id;
    shipment.negotiated_rate = dto.awarded_rate;
    await this.shipmentRepo.save(shipment);

    // Create event
    await this.addShipmentEvent(organizationId, tender.shipment_id, userId, {
      event_type: 'AWARDED',
      description: `Tender awarded to carrier ${carrier.name} at rate ${dto.awarded_rate}`,
    });

    // Emit event
    this.eventEmitter.emit('transportation.tender.awarded', {
      tender: updated,
      shipment,
      carrier,
      userId,
      organizationId,
    });

    // Audit
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'AWARD',
      resource_type: 'tender',
      resource_id: tenderId,
      metadata: { new_values: { status: TenderStatus.AWARDED, carrier_id: dto.carrier_id, awarded_rate: dto.awarded_rate } },
    });

    // Notify carrier
    // In real implementation, send notification to carrier

    return updated;
  }

  // ==================== ANALYTICS ====================

  async getCarrierPerformanceReport(
    organizationId: string,
    carrierId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<any> {
    const carrier = await this.getCarrier(organizationId, carrierId);

    const performance = await this.carrierPerformanceRepo.find({
      where: {
        carrier_id: carrierId,
        organization_id: organizationId,
        period_start: MoreThanOrEqual(periodStart),
        period_end: LessThanOrEqual(periodEnd),
      },
      order: { period_start: 'ASC' },
    });

    const shipments = await this.shipmentRepo.find({
      where: {
        carrier_id: carrierId,
        organization_id: organizationId,
        pickup_date: Between(periodStart, periodEnd),
      },
    });

    const totalShipments = shipments.length;
    const delivered = shipments.filter(s => s.status === ShipmentStatus.DELIVERED || s.status === ShipmentStatus.COMPLETED).length;
    const onTime = shipments.filter(s => s.status === ShipmentStatus.DELIVERED && !s.is_overdue).length;
    const late = shipments.filter(s => s.is_overdue).length;
    const cancelled = shipments.filter(s => s.status === ShipmentStatus.CANCELLED).length;

    const totalCost = shipments.reduce((sum, s) => sum + s.final_charge, 0);
    const avgCost = totalShipments > 0 ? totalCost / totalShipments : 0;

    return {
      carrier: {
        id: carrier.id,
        name: carrier.name,
        carrier_code: carrier.carrier_code,
        rating: carrier.rating,
      },
      period: { start: periodStart, end: periodEnd },
      summary: {
        total_shipments: totalShipments,
        delivered,
        on_time: onTime,
        late,
        cancelled,
        on_time_percentage: totalShipments > 0 ? (onTime / totalShipments) * 100 : 0,
        total_cost: totalCost,
        average_cost_per_shipment: avgCost,
      },
      performance_history: performance,
      trend: shipments.reduce((acc, s) => {
        const week = s.pickup_date?.toISOString().slice(0, 10) || 'unknown';
        acc[week] = (acc[week] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  async getShipmentMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const shipments = await this.shipmentRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(dateFrom, dateTo),
      },
    });

    const total = shipments.length;
    const byStatus = shipments.reduce((acc, s) => {
      acc[s.status] = (acc[s.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byMode = shipments.reduce((acc, s) => {
      acc[s.shipment_mode] = (acc[s.shipment_mode] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byCarrier = shipments.reduce((acc, s) => {
      const carrierName = s.carrier?.name || 'No Carrier';
      acc[carrierName] = (acc[carrierName] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const delivered = shipments.filter(s => s.status === ShipmentStatus.DELIVERED || s.status === ShipmentStatus.COMPLETED);
    const onTime = delivered.filter(s => !s.is_overdue).length;
    const late = delivered.filter(s => s.is_overdue).length;

    const totalCost = shipments.reduce((sum, s) => sum + s.final_charge, 0);
    const totalWeight = shipments.reduce((sum, s) => sum + s.weight, 0);
    const totalDistance = shipments.reduce((sum, s) => sum + s.distance_miles, 0);

    return {
      summary: {
        total,
        delivered: delivered.length,
        on_time: onTime,
        late,
        on_time_percentage: delivered.length > 0 ? (onTime / delivered.length) * 100 : 0,
        total_cost: totalCost,
        total_weight: totalWeight,
        total_distance_miles: totalDistance,
        avg_cost_per_shipment: total > 0 ? totalCost / total : 0,
        avg_cost_per_mile: totalDistance > 0 ? totalCost / totalDistance : 0,
      },
      by_status: byStatus,
      by_mode: byMode,
      by_carrier: byCarrier,
      trend: shipments.reduce((acc, s) => {
        const week = s.created_at.toISOString().slice(0, 10);
        acc[week] = (acc[week] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }

  async getTenderMetrics(organizationId: string, dateFrom: Date, dateTo: Date): Promise<any> {
    const tenders = await this.tenderRepo.find({
      where: {
        organization_id: organizationId,
        tender_date: Between(dateFrom, dateTo),
      },
    });

    const total = tenders.length;
    const awarded = tenders.filter(t => t.status === TenderStatus.AWARDED).length;
    const totalSavings = tenders.filter(t => t.status === TenderStatus.AWARDED).reduce((sum, t) => sum + t.savings, 0);
    const avgBidsPerTender = total > 0 ? tenders.reduce((sum, t) => sum + t.bid_count, 0) / total : 0;

    return {
      summary: {
        total,
        awarded,
        award_rate: total > 0 ? (awarded / total) * 100 : 0,
        total_savings: totalSavings,
        avg_savings_per_award: awarded > 0 ? totalSavings / awarded : 0,
        avg_bids_per_tender: avgBidsPerTender,
      },
      by_status: tenders.reduce((acc, t) => {
        acc[t.status] = (acc[t.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}
