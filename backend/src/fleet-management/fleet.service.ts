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

import {
  FleetDriver,
  FleetEvent,
  FleetMaintenance,
  FleetTrip,
  FleetVehicle,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  costPerKm,
  depreciate,
  fleetSummary,
  fuelEfficiency,
  maintenanceDue,
  monthsInService,
  projectedOdometer,
  round2,
  totalCostOfOwnership,
  utilizationScore,
} from './fleet-math.util';

export interface FleetActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Vehicle lifecycle, trips, maintenance and cost analytics. */
@Injectable()
export class FleetService {
  private readonly logger = new Logger(FleetService.name);

  constructor(
    @InjectRepository(FleetVehicle)
    private readonly vehicles: Repository<FleetVehicle>,
    @InjectRepository(FleetDriver)
    private readonly drivers: Repository<FleetDriver>,
    @InjectRepository(FleetTrip)
    private readonly trips: Repository<FleetTrip>,
    @InjectRepository(FleetMaintenance)
    private readonly maintenance: Repository<FleetMaintenance>,
    @InjectRepository(FleetEvent)
    private readonly events: Repository<FleetEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): FleetActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: FleetActor,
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
      this.logger.warn(`Fleet audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Fleet event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    action: string,
    vehicleId?: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        vehicleId: vehicleId || null,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async vehicleOrThrow(organizationId: string, id: string) {
    const vehicle = await this.vehicles.findOne({ where: { id, organizationId } });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    return vehicle;
  }

  private depreciationOf(vehicle: FleetVehicle) {
    return depreciate(
      vehicle.depreciationMethod as any,
      Number(vehicle.acquisitionCost),
      Number(vehicle.salvageValue),
      Number(vehicle.usefulLifeMonths),
      monthsInService(vehicle.acquisitionDate, new Date()),
      Number(vehicle.decliningRatePct) || undefined,
    );
  }

  async createVehicle(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.vehicles.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Vehicle code ${code} already exists`);
    if (!input.name || !input.registration_number) {
      throw new BadRequestException('name and registration_number are required');
    }
    const vehicle = this.vehicles.create({
      organizationId,
      code,
      name: String(input.name).trim(),
      registrationNumber: String(input.registration_number).trim(),
      vin: input.vin || null,
      vehicleType: input.vehicle_type || 'truck',
      fuelType: input.fuel_type || 'diesel',
      acquisitionCost: round2(Number(input.acquisition_cost) || 0),
      acquisitionDate: input.acquisition_date,
      salvageValue: round2(Number(input.salvage_value) || 0),
      usefulLifeMonths: Math.max(1, Math.trunc(Number(input.useful_life_months) || 60)),
      depreciationMethod: input.depreciation_method || 'straight_line',
      decliningRatePct: Number(input.declining_rate_pct) || 0,
      odometerKm: round2(Number(input.odometer_km) || 0),
      avgMonthlyKm: round2(Number(input.avg_monthly_km) || 0),
      serviceIntervalKm: round2(Number(input.service_interval_km) || 0),
      currency: String(input.currency || 'INR').toUpperCase(),
      status: 'active',
      notes: input.notes || null,
    });
    const saved = await this.vehicles.save(vehicle);
    await this.event(organizationId, actor.id, 'vehicle_created', saved.id, code);
    await this.log(actor, 'fleet.vehicle.created', 'fleet_vehicle', saved.id, { code });
    await this.emit(organizationId, 'fleet.vehicle.created', { vehicle_id: saved.id, code });
    return saved;
  }

  async listVehicles(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.vehicles
      .createQueryBuilder('v')
      .where('v.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('v.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('v.code', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getVehicle(organizationId: string, id: string) {
    const vehicle = await this.vehicleOrThrow(organizationId, id);
    const [trips, maintenance, events] = await Promise.all([
      this.trips.find({ where: { organizationId, vehicleId: id }, order: { startDate: 'DESC' } }),
      this.maintenance.find({
        where: { organizationId, vehicleId: id },
        order: { dueDate: 'ASC' },
      }),
      this.events.find({
        where: { organizationId, vehicleId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    const depreciation = this.depreciationOf(vehicle);
    const totalDistance = trips.reduce((sum, trip) => sum + Number(trip.distanceKm), 0);
    const totalFuel = trips.reduce((sum, trip) => sum + Number(trip.fuelLiters), 0);
    const totalFuelCost = trips.reduce((sum, trip) => sum + Number(trip.fuelCost), 0);
    const maintenanceCost = maintenance
      .filter((row) => row.status === 'completed')
      .reduce((sum, row) => sum + Number(row.cost), 0);
    const tco = totalCostOfOwnership({
      acquisition_cost: Number(vehicle.acquisitionCost),
      fuel_cost: totalFuelCost,
      maintenance_cost: maintenanceCost,
      distance_km: totalDistance,
    });
    const nextService = maintenance.find((row) => row.status === 'scheduled') || null;
    return {
      ...vehicle,
      depreciation,
      trips,
      maintenance,
      events,
      analytics: {
        total_distance_km: round2(totalDistance),
        fuel_efficiency_km_per_l: fuelEfficiency(totalDistance, totalFuel),
        cost_per_km: costPerKm(tco.total_cost, totalDistance),
        total_cost_of_ownership: tco.total_cost,
        projected_odometer_next_month: projectedOdometer(
          Number(vehicle.odometerKm),
          Number(vehicle.avgMonthlyKm),
          1,
        ),
        service_due: nextService
          ? maintenanceDue(Number(vehicle.odometerKm), Number(nextService.dueOdometerKm))
          : { due: false, remainingKm: 0, overdueKm: 0 },
      },
    };
  }

  async updateVehicle(
    userId: string,
    organizationId: string,
    id: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const vehicle = await this.vehicleOrThrow(organizationId, id);
    if (vehicle.status === 'retired') {
      throw new BadRequestException('A retired vehicle cannot be updated');
    }
    if (input.name !== undefined) vehicle.name = String(input.name).trim();
    if (input.odometer_km !== undefined) {
      const odometer = Number(input.odometer_km);
      if (odometer < Number(vehicle.odometerKm)) {
        throw new BadRequestException('odometer_km cannot decrease');
      }
      vehicle.odometerKm = round2(odometer);
    }
    if (input.avg_monthly_km !== undefined) {
      vehicle.avgMonthlyKm = round2(Number(input.avg_monthly_km) || 0);
    }
    if (input.service_interval_km !== undefined) {
      vehicle.serviceIntervalKm = round2(Number(input.service_interval_km) || 0);
    }
    if (input.status !== undefined) vehicle.status = input.status;
    if (input.notes !== undefined) vehicle.notes = input.notes || null;
    const saved = await this.vehicles.save(vehicle);
    await this.event(organizationId, actor.id, 'vehicle_updated', id);
    await this.log(actor, 'fleet.vehicle.updated', 'fleet_vehicle', id);
    return saved;
  }

  async retireVehicle(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const vehicle = await this.vehicleOrThrow(organizationId, id);
    if (vehicle.status === 'retired') {
      throw new BadRequestException('Vehicle is already retired');
    }
    vehicle.status = 'retired';
    const saved = await this.vehicles.save(vehicle);
    await this.event(organizationId, actor.id, 'vehicle_retired', id);
    await this.log(actor, 'fleet.vehicle.retired', 'fleet_vehicle', id);
    await this.emit(organizationId, 'fleet.vehicle.retired', { vehicle_id: id });
    return saved;
  }

  async createDriver(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const duplicate = await this.drivers.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Driver code ${code} already exists`);
    if (!input.name || !input.license_number) {
      throw new BadRequestException('name and license_number are required');
    }
    const driver = this.drivers.create({
      organizationId,
      code,
      name: String(input.name).trim(),
      licenseNumber: String(input.license_number).trim(),
      phone: input.phone || null,
      status: 'active',
    });
    const saved = await this.drivers.save(driver);
    await this.event(organizationId, actor.id, 'driver_created', undefined, code);
    await this.log(actor, 'fleet.driver.created', 'fleet_driver', saved.id, { code });
    return saved;
  }

  async listDrivers(organizationId: string) {
    return this.drivers.find({
      where: { organizationId },
      order: { code: 'ASC' },
      take: MAX_ROWS,
    });
  }

  async createTrip(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const vehicle = await this.vehicleOrThrow(organizationId, input.vehicle_id);
    if (vehicle.status === 'retired') {
      throw new BadRequestException('Cannot log a trip against a retired vehicle');
    }
    if (input.driver_id) {
      const driver = await this.drivers.findOne({
        where: { id: input.driver_id, organizationId },
      });
      if (!driver) throw new NotFoundException('Driver not found');
    }
    const trip = this.trips.create({
      organizationId,
      vehicleId: vehicle.id,
      driverId: input.driver_id || null,
      startDate: input.start_date,
      endDate: input.end_date || null,
      distanceKm: round2(Number(input.distance_km) || 0),
      fuelLiters: round2(Number(input.fuel_liters) || 0),
      fuelCost: round2(Number(input.fuel_cost) || 0),
      status: 'planned',
    });
    const saved = await this.trips.save(trip);
    await this.event(organizationId, actor.id, 'trip_created', vehicle.id, saved.id);
    await this.log(actor, 'fleet.trip.created', 'fleet_trip', saved.id, {
      vehicle_id: vehicle.id,
    });
    return saved;
  }

  async completeTrip(
    userId: string,
    organizationId: string,
    tripId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const trip = await this.trips.findOne({ where: { id: tripId, organizationId } });
    if (!trip) throw new NotFoundException('Trip not found');
    if (trip.status !== 'planned' && trip.status !== 'in_progress') {
      throw new BadRequestException('Only an open trip can be completed');
    }
    const distance = Number(input.distance_km);
    if (!Number.isFinite(distance) || distance < 0) {
      throw new BadRequestException('distance_km must be zero or positive');
    }
    await this.dataSource.transaction(async (manager) => {
      trip.status = 'completed';
      trip.endDate = input.end_date || new Date().toISOString().slice(0, 10);
      trip.distanceKm = round2(distance);
      trip.fuelLiters = round2(Number(input.fuel_liters) || 0);
      trip.fuelCost = round2(Number(input.fuel_cost) || 0);
      await manager.save(FleetTrip, trip);
      const vehicle = await manager.findOne(FleetVehicle, {
        where: { id: trip.vehicleId, organizationId },
      });
      if (vehicle) {
        vehicle.odometerKm = round2(Number(vehicle.odometerKm) + distance);
        await manager.save(FleetVehicle, vehicle);
      }
      await manager.save(
        this.events.create({
          organizationId,
          vehicleId: trip.vehicleId,
          action: 'trip_completed',
          detail: `${distance} km · ${trip.fuelLiters} L`,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'fleet.trip.completed', 'fleet_trip', tripId, {
      vehicle_id: trip.vehicleId,
      distance_km: distance,
    });
    await this.emit(organizationId, 'fleet.trip.completed', {
      trip_id: tripId,
      vehicle_id: trip.vehicleId,
      distance_km: distance,
    });
    return this.getVehicle(organizationId, trip.vehicleId);
  }

  async scheduleMaintenance(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const vehicle = await this.vehicleOrThrow(organizationId, input.vehicle_id);
    if (!input.description) throw new BadRequestException('description is required');
    const row = this.maintenance.create({
      organizationId,
      vehicleId: vehicle.id,
      description: String(input.description).trim(),
      dueDate: input.due_date,
      dueOdometerKm: round2(Number(input.due_odometer_km) || 0),
      cost: round2(Number(input.cost) || 0),
      status: 'scheduled',
    });
    const saved = await this.maintenance.save(row);
    await this.event(organizationId, actor.id, 'maintenance_scheduled', vehicle.id, saved.id);
    await this.log(actor, 'fleet.maintenance.scheduled', 'fleet_maintenance', saved.id, {
      vehicle_id: vehicle.id,
    });
    return saved;
  }

  async completeMaintenance(
    userId: string,
    organizationId: string,
    maintenanceId: string,
    input: any,
  ) {
    const actor = this.actor(userId, organizationId);
    const row = await this.maintenance.findOne({
      where: { id: maintenanceId, organizationId },
    });
    if (!row) throw new NotFoundException('Maintenance record not found');
    if (row.status === 'completed' || row.status === 'skipped') {
      throw new BadRequestException('Maintenance record is already closed');
    }
    await this.dataSource.transaction(async (manager) => {
      row.status = 'completed';
      row.completedDate = input.completed_date || new Date().toISOString().slice(0, 10);
      if (input.cost !== undefined) row.cost = round2(Number(input.cost) || 0);
      await manager.save(FleetMaintenance, row);
      const vehicle = await manager.findOne(FleetVehicle, {
        where: { id: row.vehicleId, organizationId },
      });
      if (vehicle && input.odometer_km !== undefined) {
        const odometer = Number(input.odometer_km);
        if (odometer >= Number(vehicle.odometerKm)) {
          vehicle.odometerKm = round2(odometer);
          await manager.save(FleetVehicle, vehicle);
        }
      }
      await manager.save(
        this.events.create({
          organizationId,
          vehicleId: row.vehicleId,
          action: 'maintenance_completed',
          detail: row.description,
          actorId: actor.id,
        }),
      );
    });
    await this.log(actor, 'fleet.maintenance.completed', 'fleet_maintenance', maintenanceId, {
      vehicle_id: row.vehicleId,
    });
    await this.emit(organizationId, 'fleet.maintenance.completed', {
      maintenance_id: maintenanceId,
      vehicle_id: row.vehicleId,
    });
    return row;
  }

  async getDashboard(organizationId: string) {
    const [vehicles, trips, maintenance] = await Promise.all([
      this.vehicles.find({ where: { organizationId } }),
      this.trips.find({ where: { organizationId } }),
      this.maintenance.find({ where: { organizationId } }),
    ]);
    const depreciationRows = vehicles.map((vehicle) => this.depreciationOf(vehicle));
    const summary = fleetSummary(depreciationRows);
    const totalDistance = trips.reduce((sum, trip) => sum + Number(trip.distanceKm), 0);
    const totalFuel = trips.reduce((sum, trip) => sum + Number(trip.fuelLiters), 0);
    const availableDays = vehicles.length * 30;
    const usedDays = trips.filter((trip) => trip.status === 'completed').length;
    const overdueMaintenance = maintenance.filter(
      (row) =>
        row.status === 'scheduled' &&
        String(row.dueDate) < new Date().toISOString().slice(0, 10),
    ).length;
    return {
      vehicles: {
        total: vehicles.length,
        active: vehicles.filter((vehicle) => vehicle.status === 'active').length,
        idle: vehicles.filter((vehicle) => vehicle.status === 'idle').length,
        maintenance: vehicles.filter((vehicle) => vehicle.status === 'maintenance').length,
        retired: vehicles.filter((vehicle) => vehicle.status === 'retired').length,
      },
      total_book_value: summary.total_book_value,
      total_accumulated_depreciation: summary.total_accumulated,
      fleet_fuel_efficiency_km_per_l: fuelEfficiency(totalDistance, totalFuel),
      fleet_utilization_pct: utilizationScore(availableDays, usedDays),
      overdue_maintenance: overdueMaintenance,
      completed_trips: trips.filter((trip) => trip.status === 'completed').length,
    };
  }

  async listEvents(organizationId: string, vehicleId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (vehicleId) qb.andWhere('e.vehicle_id = :vehicleId', { vehicleId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }
}