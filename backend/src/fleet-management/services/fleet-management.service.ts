import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan, IsNull, Not, DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  Vehicle,
  Driver,
  Trip,
  TripEvent,
  VehicleMaintenance,
  MaintenancePart,
  DriverLog,
  FuelTransaction,
  Route,
  Geofence,
  VehicleTracking,
  VehicleType,
  VehicleStatus,
  FuelType,
  DriverStatus,
  LicenseClass,
  TripStatus,
  MaintenanceType,
  MaintenanceStatus,
  FuelTransactionType,
} from '../entities/fleet-management.entity';
import {
  CreateVehicleDto,
  UpdateVehicleDto,
  VehicleQueryDto,
  CreateDriverDto,
  UpdateDriverDto,
  DriverQueryDto,
  CreateTripDto,
  UpdateTripDto,
  TripQueryDto,
  CreateMaintenanceDto,
  UpdateMaintenanceDto,
  MaintenanceQueryDto,
  CreateFuelTransactionDto,
  UpdateFuelTransactionDto,
  FuelTransactionQueryDto,
  CreateRouteDto,
  UpdateRouteDto,
  RouteQueryDto,
  CreateGeofenceDto,
  UpdateGeofenceDto,
  GeofenceQueryDto,
  VehicleTrackingDto,
  TrackingQueryDto,
  CreateDriverLogDto,
  DriverLogQueryDto,
  FleetStatsDto,
  VehicleStatsDto,
  DriverStatsDto,
  TripStatsDto,
  MaintenanceStatsDto,
  FuelStatsDto,
} from '../dto/fleet-management.dto';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { InventoryService } from '../../inventory/inventory.service';
import { WmsService } from '../../wms/wms.service';
import { IamService } from '../../iam/iam.service';
import { User } from '../../iam/entities/user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Warehouse } from '../../wms/entities/warehouse.entity';

@Injectable()
export class FleetManagementService {
  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(Driver)
    private readonly driverRepository: Repository<Driver>,
    @InjectRepository(Trip)
    private readonly tripRepository: Repository<Trip>,
    @InjectRepository(TripEvent)
    private readonly tripEventRepository: Repository<TripEvent>,
    @InjectRepository(VehicleMaintenance)
    private readonly maintenanceRepository: Repository<VehicleMaintenance>,
    @InjectRepository(MaintenancePart)
    private readonly maintenancePartRepository: Repository<MaintenancePart>,
    @InjectRepository(DriverLog)
    private readonly driverLogRepository: Repository<DriverLog>,
    @InjectRepository(FuelTransaction)
    private readonly fuelTransactionRepository: Repository<FuelTransaction>,
    @InjectRepository(Route)
    private readonly routeRepository: Repository<Route>,
    @InjectRepository(Geofence)
    private readonly geofenceRepository: Repository<Geofence>,
    @InjectRepository(VehicleTracking)
    private readonly trackingRepository: Repository<VehicleTracking>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(SupplierProfile)
    private readonly supplierProfileRepository: Repository<SupplierProfile>,
    @InjectRepository(Warehouse)
    private readonly warehouseRepository: Repository<Warehouse>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly inventoryService: InventoryService,
    private readonly wmsService: WmsService,
    private readonly iamService: IamService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateVehicleNumber(organizationId: string): Promise<string> {
    const count = await this.vehicleRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'VEH';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  async generateDriverNumber(organizationId: string): Promise<string> {
    const count = await this.driverRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'DRV';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  async generateTripNumber(organizationId: string): Promise<string> {
    const count = await this.tripRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'TRP';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  async generateMaintenanceNumber(organizationId: string): Promise<string> {
    const count = await this.maintenanceRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'MNT';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  async generateFuelTransactionNumber(organizationId: string): Promise<string> {
    const count = await this.fuelTransactionRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'FUEL';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  async generateRouteNumber(organizationId: string): Promise<string> {
    const count = await this.routeRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'RTE';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  async generateDriverLogNumber(organizationId: string): Promise<string> {
    const count = await this.driverLogRepository.count({
      where: { organization_id: organizationId },
    });
    const prefix = 'LOG';
    const year = new Date().getFullYear();
    const sequence = (count + 1).toString().padStart(6, '0');
    return `${prefix}-${year}-${sequence}`;
  }

  // ==================== VEHICLE ====================

  async createVehicle(
    organizationId: string,
    userId: string,
    dto: CreateVehicleDto,
  ): Promise<Vehicle> {
    const existingVin = dto.vin
      ? await this.vehicleRepository.findOne({
          where: { vin: dto.vin, organization_id: organizationId },
        })
      : null;
    if (existingVin) {
      throw new BadRequestException('Vehicle with this VIN already exists');
    }

    const existingPlate = dto.license_plate
      ? await this.vehicleRepository.findOne({
          where: { license_plate: dto.license_plate, organization_id: organizationId },
        })
      : null;
    if (existingPlate) {
      throw new BadRequestException('Vehicle with this license plate already exists');
    }

    const vehicle = this.vehicleRepository.create({
      ...dto,
      vehicle_number: await this.generateVehicleNumber(organizationId),
      organization_id: organizationId,
    });

    const saved = await this.vehicleRepository.save(vehicle);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      resource_type: 'Vehicle',
      resource_id: saved.id,
      new_values: saved,
    });

    this.eventEmitter.emit('fleet-management.vehicle.created', {
      vehicle: saved,
      organizationId,
      userId,
    });

    return saved;
  }

  async getVehicleById(organizationId: string, id: string): Promise<Vehicle> {
    const vehicle = await this.vehicleRepository.findOne({
      where: { id, organization_id: organizationId },
      relations: ['assigned_driver', 'home_base', 'maintenance_records', 'trips', 'fuel_transactions', 'organization'],
    });

    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }

    return vehicle;
  }

  async getVehicles(
    organizationId: string,
    query: VehicleQueryDto,
  ): Promise<{ data: Vehicle[]; total: number }> {
    const qb = this.vehicleRepository
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.assigned_driver', 'ad')
      .leftJoinAndSelect('v.home_base', 'hb')
      .where('v.organization_id = :organizationId', { organizationId });

    if (query.vehicle_type) {
      qb.andWhere('v.vehicle_type = :vehicle_type', { vehicle_type: query.vehicle_type });
    }
    if (query.status) {
      qb.andWhere('v.status = :status', { status: query.status });
    }
    if (query.assigned_driver_id) {
      qb.andWhere('v.assigned_driver_id = :assigned_driver_id', { assigned_driver_id: query.assigned_driver_id });
    }
    if (query.home_base_id) {
      qb.andWhere('v.home_base_id = :home_base_id', { home_base_id: query.home_base_id });
    }

    const total = await qb.getCount();

    qb.orderBy('v.created_at', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateVehicle(
    organizationId: string,
    id: string,
    userId: string,
    dto: UpdateVehicleDto,
  ): Promise<Vehicle> {
    const vehicle = await this.getVehicleById(organizationId, id);

    const oldValues = { ...vehicle };
    Object.assign(vehicle, dto);

    const saved = await this.vehicleRepository.save(vehicle);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'UPDATE',
      resource_type: 'Vehicle',
      resource_id: id,
      old_values: oldValues,
      new_values: saved,
    });

    return saved;
  }

  async deleteVehicle(organizationId: string, id: string, userId: string): Promise<void> {
    const vehicle = await this.getVehicleById(organizationId, id);

    if (vehicle.status !== VehicleStatus.INACTIVE && vehicle.status !== VehicleStatus.RETIRED) {
      throw new BadRequestException('Can only delete inactive or retired vehicles');
    }

    await this.vehicleRepository.remove(vehicle);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'DELETE',
      resource_type: 'Vehicle',
      resource_id: id,
      old_values: vehicle,
    });
  }

  // ==================== DRIVER ====================

  async createDriver(
    organizationId: string,
    userId: string,
    dto: CreateDriverDto,
  ): Promise<Driver> {
    const user = await this.userRepository.findOne({ where: { id: dto.user_id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const existing = await this.driverRepository.findOne({
      where: { user_id: dto.user_id, organization_id: organizationId },
    });
    if (existing) {
      throw new BadRequestException('User is already a driver in this organization');
    }

    if (dto.license_number) {
      const existingLicense = await this.driverRepository.findOne({
        where: { license_number: dto.license_number, organization_id: organizationId },
      });
      if (existingLicense) {
        throw new BadRequestException('Driver with this license number already exists');
      }
    }

    const driver = this.driverRepository.create({
      ...dto,
      driver_number: await this.generateDriverNumber(organizationId),
      organization_id: organizationId,
    });

    const saved = await this.driverRepository.save(driver);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      resource_type: 'Driver',
      resource_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getDriverById(organizationId: string, id: string): Promise<Driver> {
    const driver = await this.driverRepository.findOne({
      where: { id, organization_id: organizationId },
      relations: ['user', 'trips', 'logs', 'organization'],
    });

    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    return driver;
  }

  async getDrivers(
    organizationId: string,
    query: DriverQueryDto,
  ): Promise<{ data: Driver[]; total: number }> {
    const qb = this.driverRepository
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.user', 'u')
      .where('d.organization_id = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('d.status = :status', { status: query.status });
    }
    if (query.license_class) {
      qb.andWhere('d.license_class = :license_class', { license_class: query.license_class });
    }

    const total = await qb.getCount();

    qb.orderBy('d.created_at', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateDriver(
    organizationId: string,
    id: string,
    userId: string,
    dto: UpdateDriverDto,
  ): Promise<Driver> {
    const driver = await this.getDriverById(organizationId, id);

    const oldValues = { ...driver };
    Object.assign(driver, dto);

    const saved = await this.driverRepository.save(driver);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'UPDATE',
      resource_type: 'Driver',
      resource_id: id,
      old_values: oldValues,
      new_values: saved,
    });

    return saved;
  }

  // ==================== TRIP ====================

  async createTrip(
    organizationId: string,
    userId: string,
    dto: CreateTripDto,
  ): Promise<Trip> {
    const vehicle = await this.getVehicleById(organizationId, dto.vehicle_id);
    const driver = await this.getDriverById(organizationId, dto.driver_id);

    if (vehicle.status !== VehicleStatus.ACTIVE) {
      throw new BadRequestException('Vehicle is not active');
    }
    if (driver.status !== DriverStatus.ACTIVE) {
      throw new BadRequestException('Driver is not active');
    }
    if (vehicle.assigned_driver_id && vehicle.assigned_driver_id !== dto.driver_id) {
      throw new BadRequestException('Vehicle is assigned to another driver');
    }

    const trip = this.tripRepository.create({
      ...dto,
      trip_number: await this.generateTripNumber(organizationId),
      organization_id: organizationId,
      status: TripStatus.PLANNED,
    });

    const saved = await this.tripRepository.save(trip);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      resource_type: 'Trip',
      resource_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getTripById(organizationId: string, id: string): Promise<Trip> {
    const trip = await this.tripRepository.findOne({
      where: { id, organization_id: organizationId },
      relations: ['vehicle', 'driver', 'events', 'organization'],
    });

    if (!trip) {
      throw new NotFoundException('Trip not found');
    }

    return trip;
  }

  async updateTrip(
    organizationId: string,
    id: string,
    userId: string,
    dto: UpdateTripDto,
  ): Promise<Trip> {
    const trip = await this.getTripById(organizationId, id);
    if (trip.status === TripStatus.COMPLETED || trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Cannot update a completed or cancelled trip');
    }

    const vehicleId = dto.vehicle_id ?? trip.vehicle_id;
    const driverId = dto.driver_id ?? trip.driver_id;
    if (dto.vehicle_id || dto.driver_id) {
      const [vehicle, driver] = await Promise.all([
        this.getVehicleById(organizationId, vehicleId),
        this.getDriverById(organizationId, driverId),
      ]);
      if (vehicle.status !== VehicleStatus.ACTIVE) {
        throw new BadRequestException('Vehicle is not active');
      }
      if (driver.status !== DriverStatus.ACTIVE) {
        throw new BadRequestException('Driver is not active');
      }
      if (vehicle.assigned_driver_id && vehicle.assigned_driver_id !== driverId) {
        throw new BadRequestException('Vehicle is assigned to another driver');
      }
    }

    const oldValues = { ...trip };
    Object.assign(trip, dto);
    const saved = await this.tripRepository.save(trip);
    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'UPDATE',
      resource_type: 'Trip',
      resource_id: id,
      metadata: { old_values: oldValues, new_values: saved },
    });
    return saved;
  }

  async getTrips(
    organizationId: string,
    query: TripQueryDto,
  ): Promise<{ data: Trip[]; total: number }> {
    const qb = this.tripRepository
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.vehicle', 'v')
      .leftJoinAndSelect('t.driver', 'd')
      .where('t.organization_id = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('t.status = :status', { status: query.status });
    }
    if (query.vehicle_id) {
      qb.andWhere('t.vehicle_id = :vehicle_id', { vehicle_id: query.vehicle_id });
    }
    if (query.driver_id) {
      qb.andWhere('t.driver_id = :driver_id', { driver_id: query.driver_id });
    }
    if (query.shipment_id) {
      qb.andWhere('t.shipment_id = :shipment_id', { shipment_id: query.shipment_id });
    }
    if (query.planned_start_from) {
      qb.andWhere('t.planned_start >= :planned_start_from', { planned_start_from: query.planned_start_from });
    }
    if (query.planned_start_to) {
      qb.andWhere('t.planned_start <= :planned_start_to', { planned_start_to: query.planned_start_to });
    }

    const total = await qb.getCount();

    qb.orderBy('t.planned_start', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  async startTrip(
    organizationId: string,
    id: string,
    userId: string,
  ): Promise<Trip> {
    const trip = await this.getTripById(organizationId, id);

    if (trip.status !== TripStatus.PLANNED) {
      throw new BadRequestException('Can only start planned trips');
    }

    trip.status = TripStatus.IN_PROGRESS;
    trip.actual_start = new Date();

    const saved = await this.tripRepository.save(trip);

    // Create start event
    await this.tripEventRepository.save(
      this.tripEventRepository.create({
        trip_id: id,
        event_type: 'START',
        timestamp: new Date(),
        location: trip.route?.start_location,
        organization_id: organizationId,
      }),
    );

    // Update vehicle odometer if provided
    if (trip.vehicle) {
      // Vehicle odometer will be updated from tracking
    }

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'START',
      resource_type: 'Trip',
      resource_id: id,
      new_values: { status: TripStatus.IN_PROGRESS, actual_start: saved.actual_start },
    });

    return this.getTripById(organizationId, id);
  }

  async completeTrip(
    organizationId: string,
    id: string,
    userId: string,
  ): Promise<Trip> {
    const trip = await this.getTripById(organizationId, id);

    if (trip.status !== TripStatus.IN_PROGRESS) {
      throw new BadRequestException('Can only complete in-progress trips');
    }

    trip.status = TripStatus.COMPLETED;
    trip.actual_end = new Date();

    const saved = await this.tripRepository.save(trip);

    // Create completion event
    await this.tripEventRepository.save(
      this.tripEventRepository.create({
        trip_id: id,
        event_type: 'ARRIVAL',
        timestamp: new Date(),
        location: trip.route?.end_location,
        organization_id: organizationId,
      }),
    );

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'COMPLETE',
      resource_type: 'Trip',
      resource_id: id,
      new_values: { status: TripStatus.COMPLETED, actual_end: saved.actual_end },
    });

    return this.getTripById(organizationId, id);
  }

  async cancelTrip(
    organizationId: string,
    id: string,
    userId: string,
    reason?: string,
  ): Promise<Trip> {
    const trip = await this.getTripById(organizationId, id);

    if ([TripStatus.COMPLETED, TripStatus.CANCELLED].includes(trip.status)) {
      throw new BadRequestException('Cannot cancel trip in current state');
    }

    trip.status = TripStatus.CANCELLED;
    trip.metadata = { ...trip.metadata, cancel_reason: reason, cancelled_at: new Date(), cancelled_by: userId };

    const saved = await this.tripRepository.save(trip);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CANCEL',
      resource_type: 'Trip',
      resource_id: id,
      new_values: { status: TripStatus.CANCELLED, reason },
    });

    return saved;
  }

  // ==================== MAINTENANCE ====================

  async createMaintenance(
    organizationId: string,
    userId: string,
    dto: CreateMaintenanceDto,
  ): Promise<VehicleMaintenance> {
    const vehicle = await this.getVehicleById(organizationId, dto.vehicle_id);

    const maintenance = this.maintenanceRepository.create({
      ...dto,
      maintenance_number: await this.generateMaintenanceNumber(organizationId),
      organization_id: organizationId,
      status: MaintenanceStatus.SCHEDULED,
    });

    const saved = await this.maintenanceRepository.save(maintenance);

    // Update vehicle next maintenance date
    vehicle.next_maintenance_at = dto.scheduled_date;
    await this.vehicleRepository.save(vehicle);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      resource_type: 'VehicleMaintenance',
      resource_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getMaintenanceById(organizationId: string, id: string): Promise<VehicleMaintenance> {
    const maintenance = await this.maintenanceRepository.findOne({
      where: { id, organization_id: organizationId },
      relations: ['vehicle', 'service_provider', 'parts', 'organization'],
    });

    if (!maintenance) {
      throw new NotFoundException('Maintenance record not found');
    }

    return maintenance;
  }

  async getMaintenance(
    organizationId: string,
    query: MaintenanceQueryDto,
  ): Promise<{ data: VehicleMaintenance[]; total: number }> {
    const qb = this.maintenanceRepository
      .createQueryBuilder('vm')
      .leftJoinAndSelect('vm.vehicle', 'v')
      .leftJoinAndSelect('vm.service_provider', 'sp')
      .where('vm.organization_id = :organizationId', { organizationId });

    if (query.maintenance_type) {
      qb.andWhere('vm.maintenance_type = :maintenance_type', { maintenance_type: query.maintenance_type });
    }
    if (query.status) {
      qb.andWhere('vm.status = :status', { status: query.status });
    }
    if (query.vehicle_id) {
      qb.andWhere('vm.vehicle_id = :vehicle_id', { vehicle_id: query.vehicle_id });
    }
    if (query.scheduled_date_from) {
      qb.andWhere('vm.scheduled_date >= :scheduled_date_from', { scheduled_date_from: query.scheduled_date_from });
    }
    if (query.scheduled_date_to) {
      qb.andWhere('vm.scheduled_date <= :scheduled_date_to', { scheduled_date_to: query.scheduled_date_to });
    }

    const total = await qb.getCount();

    qb.orderBy('vm.scheduled_date', 'ASC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  async completeMaintenance(
    organizationId: string,
    id: string,
    userId: string,
    dto: UpdateMaintenanceDto,
  ): Promise<VehicleMaintenance> {
    const maintenance = await this.getMaintenanceById(organizationId, id);

    if (maintenance.status === MaintenanceStatus.COMPLETED) {
      throw new BadRequestException('Maintenance already completed');
    }

    maintenance.status = MaintenanceStatus.COMPLETED;
    maintenance.actual_end = new Date();
    Object.assign(maintenance, dto);

    const saved = await this.maintenanceRepository.save(maintenance);

    // Update vehicle
    const vehicle = await this.getVehicleById(organizationId, maintenance.vehicle_id);
    vehicle.last_maintenance_at = new Date();
    vehicle.odometer_reading = dto.odometer_at_service || vehicle.odometer_reading;
    await this.vehicleRepository.save(vehicle);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'COMPLETE',
      resource_type: 'VehicleMaintenance',
      resource_id: id,
      new_values: { status: MaintenanceStatus.COMPLETED, actual_end: saved.actual_end },
    });

    return saved;
  }

  // ==================== FUEL TRANSACTION ====================

  async createFuelTransaction(
    organizationId: string,
    userId: string,
    dto: CreateFuelTransactionDto,
  ): Promise<FuelTransaction> {
    const vehicle = await this.getVehicleById(organizationId, dto.vehicle_id);

    const transaction = this.fuelTransactionRepository.create({
      ...dto,
      transaction_number: await this.generateFuelTransactionNumber(organizationId),
      organization_id: organizationId,
      total_cost: dto.quantity_liters * dto.price_per_liter,
    });

    const saved = await this.fuelTransactionRepository.save(transaction);

    // Update vehicle fuel stats
    vehicle.total_fuel_consumed += dto.quantity_liters;
    vehicle.odometer_reading = dto.odometer_reading || vehicle.odometer_reading;
    await this.vehicleRepository.save(vehicle);

    await this.auditService.log({
      organization_id: organizationId,
      user_id: userId,
      action: 'CREATE',
      resource_type: 'FuelTransaction',
      resource_id: saved.id,
      new_values: saved,
    });

    return saved;
  }

  async getFuelTransactions(
    organizationId: string,
    query: FuelTransactionQueryDto,
  ): Promise<{ data: FuelTransaction[]; total: number }> {
    const qb = this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .leftJoinAndSelect('ft.vehicle', 'v')
      .leftJoinAndSelect('ft.fuel_station', 'fs')
      .where('ft.organization_id = :organizationId', { organizationId });

    if (query.vehicle_id) {
      qb.andWhere('ft.vehicle_id = :vehicle_id', { vehicle_id: query.vehicle_id });
    }
    if (query.transaction_type) {
      qb.andWhere('ft.transaction_type = :transaction_type', { transaction_type: query.transaction_type });
    }
    if (query.transaction_date_from) {
      qb.andWhere('ft.transaction_date >= :transaction_date_from', { transaction_date_from: query.transaction_date_from });
    }
    if (query.transaction_date_to) {
      qb.andWhere('ft.transaction_date <= :transaction_date_to', { transaction_date_to: query.transaction_date_to });
    }

    const total = await qb.getCount();

    qb.orderBy('ft.transaction_date', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== ROUTE ====================

  async createRoute(
    organizationId: string,
    userId: string,
    dto: CreateRouteDto,
  ): Promise<Route> {
    const route = this.routeRepository.create({
      ...dto,
      route_number: await this.generateRouteNumber(organizationId),
      organization_id: organizationId,
    });

    return this.routeRepository.save(route);
  }

  async getRouteById(organizationId: string, id: string): Promise<Route> {
    const route = await this.routeRepository.findOne({
      where: { id, organization_id: organizationId },
      relations: ['organization'],
    });

    if (!route) {
      throw new NotFoundException('Route not found');
    }

    return route;
  }

  async getRoutes(
    organizationId: string,
    query: RouteQueryDto,
  ): Promise<{ data: Route[]; total: number }> {
    const qb = this.routeRepository
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });

    if (query.status) {
      qb.andWhere('r.status = :status', { status: query.status });
    }

    const total = await qb.getCount();

    qb.orderBy('r.created_at', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  async updateRoute(
    organizationId: string,
    id: string,
    userId: string,
    dto: UpdateRouteDto,
  ): Promise<Route> {
    const route = await this.getRouteById(organizationId, id);

    Object.assign(route, dto);

    return this.routeRepository.save(route);
  }

  // ==================== GEOFENCE ====================

  async createGeofence(
    organizationId: string,
    userId: string,
    dto: CreateGeofenceDto,
  ): Promise<Geofence> {
    const geofence = this.geofenceRepository.create({
      ...dto,
      organization_id: organizationId,
    });

    return this.geofenceRepository.save(geofence);
  }

  async getGeofenceById(organizationId: string, id: string): Promise<Geofence> {
    const geofence = await this.geofenceRepository.findOne({
      where: { id, organization_id: organizationId },
      relations: ['organization'],
    });

    if (!geofence) {
      throw new NotFoundException('Geofence not found');
    }

    return geofence;
  }

  async getGeofences(
    organizationId: string,
    query: GeofenceQueryDto,
  ): Promise<{ data: Geofence[]; total: number }> {
    const qb = this.geofenceRepository
      .createQueryBuilder('g')
      .where('g.organization_id = :organizationId', { organizationId });

    if (query.is_active !== undefined) {
      qb.andWhere('g.is_active = :is_active', { is_active: query.is_active });
    }

    const total = await qb.getCount();

    qb.orderBy('g.created_at', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  async checkGeofenceEntry(
    organizationId: string,
    vehicleId: string,
    location: Record<string, any>,
  ): Promise<Geofence[]> {
    const geofences = await this.geofenceRepository.find({
      where: { organization_id: organizationId, is_active: true },
    });

    const entered: Geofence[] = [];

    for (const geofence of geofences) {
      if (this.isPointInGeofence(location, geofence)) {
        entered.push(geofence);
      }
    }

    return entered;
  }

  private isPointInGeofence(location: Record<string, any>, geofence: Geofence): boolean {
    // Simplified point-in-geofence check
    // In production, use proper geospatial library
    return false;
  }

  // ==================== TRACKING ====================

  async addVehicleTracking(
    organizationId: string,
    dto: VehicleTrackingDto,
  ): Promise<VehicleTracking> {
    const vehicle = await this.getVehicleById(organizationId, dto.vehicle_id);

    const tracking = this.trackingRepository.create({
      ...dto,
      organization_id: organizationId,
    });

    const saved = await this.trackingRepository.save(tracking);

    // Update vehicle real-time data
    vehicle.odometer_reading = dto.odometer || vehicle.odometer_reading;
    await this.vehicleRepository.save(vehicle);

    // Check geofences
    const geofences = await this.checkGeofenceEntry(organizationId, dto.vehicle_id, dto.location);
    if (geofences.length > 0) {
      for (const geofence of geofences) {
        this.eventEmitter.emit('fleet-management.geofence.entered', {
          vehicle_id: dto.vehicle_id,
          geofence,
          location: dto.location,
          timestamp: dto.timestamp,
          organizationId,
        });
      }
    }

    return saved;
  }

  async getVehicleTracking(
    organizationId: string,
    query: TrackingQueryDto,
  ): Promise<{ data: VehicleTracking[]; total: number }> {
    const qb = this.trackingRepository
      .createQueryBuilder('vt')
      .where('vt.organization_id = :organizationId', { organizationId })
      .andWhere('vt.vehicle_id = :vehicle_id', { vehicle_id: query.vehicle_id });

    if (query.timestamp_from) {
      qb.andWhere('vt.timestamp >= :timestamp_from', { timestamp_from: query.timestamp_from });
    }
    if (query.timestamp_to) {
      qb.andWhere('vt.timestamp <= :timestamp_to', { timestamp_to: query.timestamp_to });
    }

    const total = await qb.getCount();

    qb.orderBy('vt.timestamp', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 100);

    const data = await qb.getMany();

    return { data, total };
  }

  async getLatestLocation(organizationId: string, vehicleId: string): Promise<VehicleTracking | null> {
    return this.trackingRepository.findOne({
      where: { organization_id: organizationId, vehicle_id: vehicleId },
      order: { timestamp: 'DESC' },
    });
  }

  // ==================== DRIVER LOG ====================

  async createDriverLog(
    organizationId: string,
    userId: string,
    dto: CreateDriverLogDto,
  ): Promise<DriverLog> {
    const driver = await this.getDriverById(organizationId, dto.driver_id);

    const log = this.driverLogRepository.create({
      ...dto,
      log_number: await this.generateDriverLogNumber(organizationId),
      organization_id: organizationId,
    });

    return this.driverLogRepository.save(log);
  }

  async getDriverLogs(
    organizationId: string,
    query: DriverLogQueryDto,
  ): Promise<{ data: DriverLog[]; total: number }> {
    const qb = this.driverLogRepository
      .createQueryBuilder('dl')
      .leftJoinAndSelect('dl.driver', 'd')
      .where('dl.organization_id = :organizationId', { organizationId });

    if (query.driver_id) {
      qb.andWhere('dl.driver_id = :driver_id', { driver_id: query.driver_id });
    }
    if (query.log_date_from) {
      qb.andWhere('dl.log_date >= :log_date_from', { log_date_from: query.log_date_from });
    }
    if (query.log_date_to) {
      qb.andWhere('dl.log_date <= :log_date_to', { log_date_to: query.log_date_to });
    }

    const total = await qb.getCount();

    qb.orderBy('dl.log_date', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 50);

    const data = await qb.getMany();

    return { data, total };
  }

  // ==================== STATISTICS ====================

  async getFleetStats(
    organizationId: string,
    dto: FleetStatsDto,
  ): Promise<any> {
    const dateFrom = dto.date_from ? new Date(dto.date_from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = dto.date_to ? new Date(dto.date_to) : new Date();

    const [
      totalVehicles,
      activeVehicles,
      totalDrivers,
      activeDrivers,
      totalTrips,
      completedTrips,
      totalMaintenance,
      completedMaintenance,
    ] = await Promise.all([
      this.vehicleRepository.count({ where: { organization_id: organizationId } }),
      this.vehicleRepository.count({ where: { organization_id: organizationId, status: VehicleStatus.ACTIVE } }),
      this.driverRepository.count({ where: { organization_id: organizationId } }),
      this.driverRepository.count({ where: { organization_id: organizationId, status: DriverStatus.ACTIVE } }),
      this.tripRepository.count({ where: { organization_id: organizationId, created_at: Between(dateFrom, dateTo) } }),
      this.tripRepository.count({ where: { organization_id: organizationId, status: TripStatus.COMPLETED, created_at: Between(dateFrom, dateTo) } }),
      this.maintenanceRepository.count({ where: { organization_id: organizationId, created_at: Between(dateFrom, dateTo) } }),
      this.maintenanceRepository.count({ where: { organization_id: organizationId, status: MaintenanceStatus.COMPLETED, created_at: Between(dateFrom, dateTo) } }),
    ]);

    const vehicleByType = await this.vehicleRepository
      .createQueryBuilder('v')
      .select('v.vehicle_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('v.organization_id = :organizationId', { organizationId })
      .groupBy('v.vehicle_type')
      .getRawMany();

    const vehicleByStatus = await this.vehicleRepository
      .createQueryBuilder('v')
      .select('v.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('v.organization_id = :organizationId', { organizationId })
      .groupBy('v.status')
      .getRawMany();

    const totalFuel = await this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .select('SUM(ft.total_cost)', 'total')
      .where('ft.organization_id = :organizationId', { organizationId })
      .andWhere('ft.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .getRawOne();

    const totalMaintenanceCost = await this.maintenanceRepository
      .createQueryBuilder('vm')
      .select('SUM(vm.actual_cost)', 'total')
      .where('vm.organization_id = :organizationId', { organizationId })
      .andWhere('vm.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .andWhere('vm.status = :status', { status: MaintenanceStatus.COMPLETED })
      .getRawOne();

    const avgFuelEfficiency = await this.vehicleRepository
      .createQueryBuilder('v')
      .select('AVG(v.fuel_efficiency)', 'avg')
      .where('v.organization_id = :organizationId', { organizationId })
      .andWhere('v.fuel_efficiency > 0')
      .getRawOne();

    return {
      period: { from: dateFrom, to: dateTo },
      vehicles: {
        total: totalVehicles,
        active: activeVehicles,
        by_type: vehicleByType,
        by_status: vehicleByStatus,
      },
      drivers: {
        total: totalDrivers,
        active: activeDrivers,
      },
      trips: {
        total: totalTrips,
        completed: completedTrips,
        completion_rate: totalTrips > 0 ? (completedTrips / totalTrips) * 100 : 0,
      },
      maintenance: {
        total: totalMaintenance,
        completed: completedMaintenance,
        completion_rate: totalMaintenance > 0 ? (completedMaintenance / totalMaintenance) * 100 : 0,
      },
      costs: {
        fuel: totalFuel?.total || 0,
        maintenance: totalMaintenanceCost?.total || 0,
      },
      avg_fuel_efficiency: avgFuelEfficiency?.avg || 0,
    };
  }

  async getVehicleStats(
    organizationId: string,
    dto: VehicleStatsDto,
  ): Promise<any> {
    const dateFrom = dto.date_from ? new Date(dto.date_from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = dto.date_to ? new Date(dto.date_to) : new Date();

    const vehicleStats = await this.vehicleRepository
      .createQueryBuilder('v')
      .leftJoin('v.trips', 't')
      .leftJoin('v.fuel_transactions', 'ft')
      .leftJoin('v.maintenance_records', 'vm')
      .select('v.id', 'vehicle_id')
      .addSelect('v.vehicle_number', 'vehicle_number')
      .addSelect('v.vehicle_type', 'vehicle_type')
      .addSelect('v.status', 'status')
      .addSelect('v.odometer_reading', 'odometer')
      .addSelect('v.total_distance_km', 'total_distance')
      .addSelect('v.total_fuel_consumed', 'fuel_consumed')
      .addSelect('v.total_cost', 'total_cost')
      .addSelect('COUNT(DISTINCT t.id)', 'trip_count')
      .addSelect('COUNT(DISTINCT vm.id)', 'maintenance_count')
      .addSelect('SUM(ft.total_cost)', 'fuel_cost')
      .where('v.organization_id = :organizationId', { organizationId })
      .groupBy('v.id')
      .getRawMany();

    return {
      period: { from: dateFrom, to: dateTo },
      vehicles: vehicleStats,
    };
  }

  async getDriverStats(
    organizationId: string,
    dto: DriverStatsDto,
  ): Promise<any> {
    const dateFrom = dto.date_from ? new Date(dto.date_from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = dto.date_to ? new Date(dto.date_to) : new Date();

    const driverStats = await this.driverRepository
      .createQueryBuilder('d')
      .leftJoin('d.trips', 't')
      .leftJoin('d.logs', 'dl')
      .select('d.id', 'driver_id')
      .addSelect('d.driver_number', 'driver_number')
      .addSelect('d.user_id', 'user_id')
      .addSelect('d.status', 'status')
      .addSelect('d.safety_score', 'safety_score')
      .addSelect('COUNT(DISTINCT t.id)', 'trip_count')
      .addSelect('SUM(t.actual_distance_km)', 'total_distance')
      .addSelect('SUM(t.total_cost)', 'trip_cost')
      .addSelect('COUNT(DISTINCT dl.id)', 'log_count')
      .addSelect('SUM(dl.driving_hours)', 'driving_hours')
      .addSelect('SUM(dl.on_duty_hours)', 'on_duty_hours')
      .where('d.organization_id = :organizationId', { organizationId })
      .groupBy('d.id')
      .getRawMany();

    return {
      period: { from: dateFrom, to: dateTo },
      drivers: driverStats,
    };
  }

  async getTripStats(
    organizationId: string,
    dto: TripStatsDto,
  ): Promise<any> {
    const dateFrom = dto.date_from ? new Date(dto.date_from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = dto.date_to ? new Date(dto.date_to) : new Date();

    const byStatus = await this.tripRepository
      .createQueryBuilder('t')
      .select('t.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('t.organization_id = :organizationId', { organizationId })
      .andWhere('t.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('t.status')
      .getRawMany();

    const byVehicle = await this.tripRepository
      .createQueryBuilder('t')
      .leftJoin('t.vehicle', 'v')
      .select('v.vehicle_number', 'vehicle')
      .addSelect('COUNT(*)', 'count')
      .addSelect('SUM(t.actual_distance_km)', 'total_distance')
      .addSelect('SUM(t.fuel_consumed)', 'fuel_consumed')
      .addSelect('SUM(t.total_cost)', 'total_cost')
      .where('t.organization_id = :organizationId', { organizationId })
      .andWhere('t.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('v.vehicle_number')
      .getRawMany();

    const totalDistance = await this.tripRepository
      .createQueryBuilder('t')
      .select('SUM(t.actual_distance_km)', 'total')
      .where('t.organization_id = :organizationId', { organizationId })
      .andWhere('t.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .getRawOne();

    const totalFuel = await this.tripRepository
      .createQueryBuilder('t')
      .select('SUM(t.fuel_consumed)', 'total')
      .where('t.organization_id = :organizationId', { organizationId })
      .andWhere('t.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .getRawOne();

    return {
      period: { from: dateFrom, to: dateTo },
      by_status: byStatus,
      by_vehicle: byVehicle,
      total_distance: totalDistance?.total || 0,
      total_fuel: totalFuel?.total || 0,
    };
  }

  async getMaintenanceStats(
    organizationId: string,
    dto: MaintenanceStatsDto,
  ): Promise<any> {
    const dateFrom = dto.date_from ? new Date(dto.date_from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = dto.date_to ? new Date(dto.date_to) : new Date();

    const byType = await this.maintenanceRepository
      .createQueryBuilder('vm')
      .select('vm.maintenance_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('vm.organization_id = :organizationId', { organizationId })
      .andWhere('vm.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('vm.maintenance_type')
      .getRawMany();

    const byStatus = await this.maintenanceRepository
      .createQueryBuilder('vm')
      .select('vm.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('vm.organization_id = :organizationId', { organizationId })
      .andWhere('vm.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('vm.status')
      .getRawMany();

    const byVehicle = await this.maintenanceRepository
      .createQueryBuilder('vm')
      .leftJoin('vm.vehicle', 'v')
      .select('v.vehicle_number', 'vehicle')
      .addSelect('COUNT(*)', 'count')
      .addSelect('SUM(vm.actual_cost)', 'total_cost')
      .where('vm.organization_id = :organizationId', { organizationId })
      .andWhere('vm.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('v.vehicle_number')
      .getRawMany();

    const totalCost = await this.maintenanceRepository
      .createQueryBuilder('vm')
      .select('SUM(vm.actual_cost)', 'total')
      .where('vm.organization_id = :organizationId', { organizationId })
      .andWhere('vm.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .andWhere('vm.status = :status', { status: MaintenanceStatus.COMPLETED })
      .getRawOne();

    const overdueCount = await this.maintenanceRepository.count({
      where: {
        organization_id: organizationId,
        status: MaintenanceStatus.SCHEDULED,
        scheduled_date: LessThan(new Date()),
      },
    });

    return {
      period: { from: dateFrom, to: dateTo },
      by_type: byType,
      by_status: byStatus,
      by_vehicle: byVehicle,
      total_cost: totalCost?.total || 0,
      overdue_count: overdueCount,
    };
  }

  async getFuelStats(
    organizationId: string,
    dto: FuelStatsDto,
  ): Promise<any> {
    const dateFrom = dto.date_from ? new Date(dto.date_from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dateTo = dto.date_to ? new Date(dto.date_to) : new Date();

    const byVehicle = await this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .leftJoin('ft.vehicle', 'v')
      .select('v.vehicle_number', 'vehicle')
      .addSelect('SUM(ft.quantity_liters)', 'total_liters')
      .addSelect('SUM(ft.total_cost)', 'total_cost')
      .addSelect('AVG(ft.price_per_liter)', 'avg_price')
      .where('ft.organization_id = :organizationId', { organizationId })
      .andWhere('ft.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('v.vehicle_number')
      .getRawMany();

    const byStation = await this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .leftJoin('ft.fuel_station', 'fs')
      .select('fs.name', 'station')
      .addSelect('SUM(ft.quantity_liters)', 'total_liters')
      .addSelect('SUM(ft.total_cost)', 'total_cost')
      .where('ft.organization_id = :organizationId', { organizationId })
      .andWhere('ft.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .groupBy('fs.name')
      .getRawMany();

    const totalLiters = await this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .select('SUM(ft.quantity_liters)', 'total')
      .where('ft.organization_id = :organizationId', { organizationId })
      .andWhere('ft.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .getRawOne();

    const totalCost = await this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .select('SUM(ft.total_cost)', 'total')
      .where('ft.organization_id = :organizationId', { organizationId })
      .andWhere('ft.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .getRawOne();

    const avgPrice = await this.fuelTransactionRepository
      .createQueryBuilder('ft')
      .select('AVG(ft.price_per_liter)', 'avg')
      .where('ft.organization_id = :organizationId', { organizationId })
      .andWhere('ft.created_at BETWEEN :dateFrom AND :dateTo', { dateFrom, dateTo })
      .getRawOne();

    return {
      period: { from: dateFrom, to: dateTo },
      by_vehicle: byVehicle,
      by_station: byStation,
      total_liters: totalLiters?.total || 0,
      total_cost: totalCost?.total || 0,
      avg_price: avgPrice?.avg || 0,
    };
  }

  // ==================== CRON JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkUpcomingMaintenance(): Promise<void> {
    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const upcomingMaintenance = await this.maintenanceRepository.find({
      where: {
        status: MaintenanceStatus.SCHEDULED,
        scheduled_date: Between(new Date(), sevenDaysFromNow),
      },
      relations: ['vehicle', 'vehicle.assigned_driver'],
    });

    for (const maintenance of upcomingMaintenance) {
      if (maintenance.vehicle.assigned_driver_id) {
        await this.notificationsService.send({
          organizationId: maintenance.organization_id,
          userId: maintenance.vehicle.assigned_driver_id,
          channel: 'in_app',
          type: 'MAINTENANCE_UPCOMING',
          title: `Maintenance Due: ${maintenance.vehicle.vehicle_number}`,
          message: `Maintenance scheduled for ${maintenance.scheduled_date?.toISOString().split('T')[0]}`,
          priority: 'NORMAL',
          metadata: { maintenance_id: maintenance.id, vehicle_id: maintenance.vehicle_id },
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkOverdueMaintenance(): Promise<void> {
    const overdueMaintenance = await this.maintenanceRepository.find({
      where: {
        status: MaintenanceStatus.SCHEDULED,
        scheduled_date: LessThan(new Date()),
      },
      relations: ['vehicle', 'vehicle.assigned_driver'],
    });

    for (const maintenance of overdueMaintenance) {
      maintenance.status = MaintenanceStatus.OVERDUE;
      await this.maintenanceRepository.save(maintenance);

      if (maintenance.vehicle.assigned_driver_id) {
        await this.notificationsService.send({
          organizationId: maintenance.organization_id,
          userId: maintenance.vehicle.assigned_driver_id,
          channel: 'in_app',
          type: 'MAINTENANCE_OVERDUE',
          title: `Maintenance Overdue: ${maintenance.vehicle.vehicle_number}`,
          message: `Maintenance was due on ${maintenance.scheduled_date?.toISOString().split('T')[0]}`,
          priority: 'HIGH',
          metadata: { maintenance_id: maintenance.id, vehicle_id: maintenance.vehicle_id },
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkLicenseExpiry(): Promise<void> {
    const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const expiringLicenses = await this.driverRepository.find({
      where: {
        status: DriverStatus.ACTIVE,
        license_expiry: LessThan(thirtyDaysFromNow),
      },
      relations: ['user'],
    });

    for (const driver of expiringLicenses) {
      await this.notificationsService.send({
        organizationId: driver.organization_id,
        userId: driver.user_id,
        channel: 'in_app',
        type: 'LICENSE_EXPIRING',
        title: `Driver License Expiring: ${driver.driver_number}`,
        message: `License expires on ${driver.license_expiry?.toISOString().split('T')[0]}`,
        priority: 'HIGH',
        metadata: { driver_id: driver.id },
      });
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkMedicalExpiry(): Promise<void> {
    const thirtyDaysFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const expiringMedical = await this.driverRepository.find({
      where: {
        status: DriverStatus.ACTIVE,
        medical_expiry: LessThan(thirtyDaysFromNow),
      },
      relations: ['user'],
    });

    for (const driver of expiringMedical) {
      await this.notificationsService.send({
        organizationId: driver.organization_id,
        userId: driver.user_id,
        channel: 'in_app',
        type: 'MEDICAL_EXPIRING',
        title: `Medical Certificate Expiring: ${driver.driver_number}`,
        message: `Medical certificate expires on ${driver.medical_expiry?.toISOString().split('T')[0]}`,
        priority: 'HIGH',
        metadata: { driver_id: driver.id },
      });
    }
  }
}
