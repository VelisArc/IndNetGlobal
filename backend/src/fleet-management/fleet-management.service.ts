import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { FleetVehicle } from './entities/fleet-vehicle.entity';
import {
  VEHICLE_STATUS,
  VEHICLE_TYPE,
} from './entities/fleet-vehicle.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class FleetManagementService {
  private readonly logger = new Logger(FleetManagementService.name);

  constructor(
    @InjectRepository(FleetVehicle)
    private readonly vehicleRepo: Repository<FleetVehicle>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listVehicles(orgId: string, filters: {
    status?: string;
    vehicleType?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.vehicleRepo
      .createQueryBuilder('v')
      .where('v.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('v.status = :status', { status: filters.status });
    }
    if (filters.vehicleType) {
      qb.andWhere('v.vehicle_type = :vehicleType', {
        vehicleType: filters.vehicleType,
      });
    }
    const [vehicles, total] = await qb
      .orderBy('v.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      vehicles,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createVehicle(actor: any, body: {
    vehicle_id: string;
    vehicle_name: string;
    vehicle_type: string;
    license_plate?: string | null;
    vin?: string | null;
    make?: string | null;
    model?: string | null;
    year?: number | null;
    purchase_cost?: number;
    specifications?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['vehicle_id', 'vehicle_name', 'vehicle_type']);
    const vehicleId = requireString(body.vehicle_id, 'vehicle_id', {
      min: 1,
      max: 100,
    });
    const vehicleName = requireString(
      body.vehicle_name,
      'vehicle_name',
      { min: 1, max: 200 },
    );
    const vehicleType = requireEnum(
      body.vehicle_type,
      'vehicle_type',
      VEHICLE_TYPE,
    );

    const existing = await this.vehicleRepo.findOne({
      where: { organization_id: orgId, vehicle_id: vehicleId },
    });
    if (existing) {
      throw new BadRequestException(
        'A vehicle with this vehicle_id already exists',
      );
    }

    const saved = await this.vehicleRepo.save(
      this.vehicleRepo.create({
        organization_id: orgId,
        vehicle_id: vehicleId,
        vehicle_name: vehicleName,
        vehicle_type: vehicleType,
        status: 'active',
        license_plate: body.license_plate || null,
        vin: body.vin || null,
        make: body.make || null,
        model: body.model || null,
        year: body.year || null,
        purchase_cost: requireNumber(body.purchase_cost, 'purchase_cost') || 0,
        current_value: requireNumber(body.purchase_cost, 'purchase_cost') || 0,
        odometer_reading: 0,
        locations: [],
        maintenance_history: [],
        last_service_date: null,
        next_service_due: null,
        specifications: body.specifications || {},
        metadata: body.metadata || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fleet.vehicle_create',
      resource_type: 'fleet_vehicle',
      resource_id: saved.id,
      metadata: {
        vehicle_id: saved.vehicle_id,
        vehicle_name: saved.vehicle_name,
        vehicle_type: saved.vehicle_type,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'fleet.vehicle_created', {
      vehicle_id: saved.id,
      vehicle_id_value: saved.vehicle_id,
      vehicle_name: saved.vehicle_name,
      vehicle_type: saved.vehicle_type,
    });

    return saved;
  }

  async getVehicle(orgId: string, id: string) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!vehicle) throw new NotFoundException('Fleet vehicle not found');
    return vehicle;
  }

  async updateLocation(
    orgId: string,
    vehicleId: string,
    actor: any,
    body: {
      latitude: number;
      longitude: number;
      timestamp: string;
      speed?: number;
      heading?: number;
    },
  ) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, organization_id: orgId },
    });
    if (!vehicle) throw new NotFoundException('Fleet vehicle not found');

    requireFields(body, ['latitude', 'longitude', 'timestamp']);

    const locations = vehicle.locations || [];
    const newLocation = {
      latitude: requireNumber(body.latitude, 'latitude'),
      longitude: requireNumber(body.longitude, 'longitude'),
      timestamp: body.timestamp,
      speed: body.speed || null,
      heading: body.heading || null,
      recorded_at: new Date().toISOString(),
    };
    locations.push(newLocation);

    const maxLocations = 500;
    if (locations.length > maxLocations) {
      locations.splice(0, locations.length - maxLocations);
    }

    vehicle.locations = locations;
    vehicle.version += 1;
    const saved = await this.vehicleRepo.save(vehicle);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fleet.location_update',
      resource_type: 'fleet_vehicle',
      resource_id: saved.id,
      metadata: {
        vehicle_id: saved.vehicle_id,
        latitude: newLocation.latitude,
        longitude: newLocation.longitude,
        timestamp: body.timestamp,
      },
    });

    return saved;
  }

  async addMaintenanceRecord(
    orgId: string,
    vehicleId: string,
    actor: any,
    body: {
      maintenance_type: string;
      service_date: string;
      cost: number;
      provider: string;
      next_service_due: string | null;
      notes: string;
    },
  ) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, organization_id: orgId },
    });
    if (!vehicle) throw new NotFoundException('Fleet vehicle not found');

    requireFields(body, ['maintenance_type', 'service_date', 'cost', 'provider']);

    const maintenanceHistory = vehicle.maintenance_history || [];
    const record: any = {
      record_id: `maint-${Date.now()}`,
      maintenance_type: body.maintenance_type,
      service_date: body.service_date,
      cost: requireNumber(body.cost, 'cost'),
      provider: requireString(body.provider, 'provider', { min: 1, max: 200 }),
      next_service_due: body.next_service_due || null,
      notes: body.notes || '',
      recorded_at: new Date().toISOString(),
    };
    maintenanceHistory.push(record);

    vehicle.maintenance_history = maintenanceHistory;
    vehicle.last_service_date = body.service_date;
    vehicle.next_service_due = body.next_service_due || null;
    vehicle.version += 1;
    const saved = await this.vehicleRepo.save(vehicle);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fleet.maintenance_record_add',
      resource_type: 'fleet_vehicle',
      resource_id: saved.id,
      metadata: {
        vehicle_id: saved.vehicle_id,
        maintenance_type: body.maintenance_type,
        cost: body.cost,
        provider: body.provider,
      },
    });

    return record;
  }

  async getSummary(orgId: string) {
    const vehicles = await this.vehicleRepo.find({
      where: { organization_id: orgId },
    });

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    let totalPurchaseCost = 0;
    let totalCurrentValue = 0;

    for (const v of vehicles) {
      byStatus[v.status] = (byStatus[v.status] || 0) + 1;
      byType[v.vehicle_type] = (byType[v.vehicle_type] || 0) + 1;
      totalPurchaseCost += v.purchase_cost;
      totalCurrentValue += v.current_value;
    }

    return {
      total_vehicles: vehicles.length,
      active_vehicles: byStatus['active'] || 0,
      maintenance_vehicles: byStatus['maintenance'] || 0,
      idle_vehicles: byStatus['idle'] || 0,
      in_transit_vehicles: byStatus['in_transit'] || 0,
      retired_vehicles: byStatus['retired'] || 0,
      vehicles_by_status: byStatus,
      vehicles_by_type: byType,
      total_purchase_cost: round2(totalPurchaseCost),
      total_current_value: round2(totalCurrentValue),
      total_depreciation: round2(totalPurchaseCost - totalCurrentValue),
    };
  }

  async getMaintenanceHistory(orgId: string, vehicleId: string) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, organization_id: orgId },
    });
    if (!vehicle) throw new NotFoundException('Fleet vehicle not found');

    return {
      vehicle_id: vehicle.id,
      vehicle_id_value: vehicle.vehicle_id,
      vehicle_name: vehicle.vehicle_name,
      maintenance_history: vehicle.maintenance_history || [],
      last_service_date: vehicle.last_service_date,
      next_service_due: vehicle.next_service_due,
      total_records: vehicle.maintenance_history?.length || 0,
    };
  }

  async getVehiclesDueService(orgId: string) {
    const vehicles = await this.vehicleRepo.find({
      where: { organization_id: orgId },
    });

    const today = new Date().toISOString().split('T')[0];
    const dueSoon = vehicles.filter(
      (v) => v.next_service_due && v.next_service_due <= today,
    );

    return {
      vehicles_due_service: dueSoon.map((v) => ({
        vehicle_id: v.id,
        vehicle_id_value: v.vehicle_id,
        vehicle_name: v.vehicle_name,
        vehicle_type: v.vehicle_type,
        status: v.status,
        last_service_date: v.last_service_date,
        next_service_due: v.next_service_due,
        odometer_reading: v.odometer_reading,
      })),
      total_due: dueSoon.length,
      generated_at: new Date().toISOString(),
    };
  }

  async archiveVehicle(
    orgId: string,
    vehicleId: string,
    actor: any,
  ) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, organization_id: orgId },
    });
    if (!vehicle) throw new NotFoundException('Fleet vehicle not found');

    vehicle.status = 'retired';
    vehicle.version += 1;
    const saved = await this.vehicleRepo.save(vehicle);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'fleet.vehicle_archive',
      resource_type: 'fleet_vehicle',
      resource_id: saved.id,
      metadata: {
        vehicle_id: saved.vehicle_id,
        vehicle_name: saved.vehicle_name,
      },
    });

    return saved;
  }
}
