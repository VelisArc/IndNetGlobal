import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { FleetManagementService } from '../services/fleet-management.service';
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
import { CurrentUser } from '../../auth/current-user.decorator';
import { User } from '../../iam/entities/user.entity';
import { OrganizationContext } from '../../auth/organization-context.decorator';

@ApiTags('Fleet Management')
@ApiBearerAuth()
@Controller('api/v1/fleet-management')
export class FleetManagementController {
  constructor(private readonly fleetManagementService: FleetManagementService) {}

  // ==================== VEHICLE ====================

  @Post('vehicles')
  @ApiOperation({ summary: 'Create vehicle' })
  @ApiResponse({ status: 201, description: 'Vehicle created successfully' })
  async createVehicle(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateVehicleDto,
  ) {
    return this.fleetManagementService.createVehicle(organizationId, user.id, dto);
  }

  @Get('vehicles')
  @ApiOperation({ summary: 'Get vehicles with filters' })
  @ApiResponse({ status: 200, description: 'List of vehicles' })
  async getVehicles(
    @OrganizationContext() organizationId: string,
    @Query() query: VehicleQueryDto,
  ) {
    return this.fleetManagementService.getVehicles(organizationId, query);
  }

  @Get('vehicles/:id')
  @ApiOperation({ summary: 'Get vehicle by ID' })
  @ApiResponse({ status: 200, description: 'Vehicle details' })
  async getVehicleById(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getVehicleById(organizationId, id);
  }

  @Put('vehicles/:id')
  @ApiOperation({ summary: 'Update vehicle' })
  @ApiResponse({ status: 200, description: 'Vehicle updated successfully' })
  async updateVehicle(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.fleetManagementService.updateVehicle(organizationId, id, user.id, dto);
  }

  @Delete('vehicles/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete vehicle' })
  @ApiResponse({ status: 204, description: 'Vehicle deleted successfully' })
  async deleteVehicle(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    await this.fleetManagementService.deleteVehicle(organizationId, id, user.id);
  }

  // ==================== DRIVER ====================

  @Post('drivers')
  @ApiOperation({ summary: 'Create driver' })
  @ApiResponse({ status: 201, description: 'Driver created successfully' })
  async createDriver(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateDriverDto,
  ) {
    return this.fleetManagementService.createDriver(organizationId, user.id, dto);
  }

  @Get('drivers')
  @ApiOperation({ summary: 'Get drivers with filters' })
  @ApiResponse({ status: 200, description: 'List of drivers' })
  async getDrivers(
    @OrganizationContext() organizationId: string,
    @Query() query: DriverQueryDto,
  ) {
    return this.fleetManagementService.getDrivers(organizationId, query);
  }

  @Get('drivers/:id')
  @ApiOperation({ summary: 'Get driver by ID' })
  @ApiResponse({ status: 200, description: 'Driver details' })
  async getDriverById(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getDriverById(organizationId, id);
  }

  @Put('drivers/:id')
  @ApiOperation({ summary: 'Update driver' })
  @ApiResponse({ status: 200, description: 'Driver updated successfully' })
  async updateDriver(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateDriverDto,
  ) {
    return this.fleetManagementService.updateDriver(organizationId, id, user.id, dto);
  }

  // ==================== TRIP ====================

  @Post('trips')
  @ApiOperation({ summary: 'Create trip' })
  @ApiResponse({ status: 201, description: 'Trip created successfully' })
  async createTrip(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateTripDto,
  ) {
    return this.fleetManagementService.createTrip(organizationId, user.id, dto);
  }

  @Get('trips')
  @ApiOperation({ summary: 'Get trips with filters' })
  @ApiResponse({ status: 200, description: 'List of trips' })
  async getTrips(
    @OrganizationContext() organizationId: string,
    @Query() query: TripQueryDto,
  ) {
    return this.fleetManagementService.getTrips(organizationId, query);
  }

  @Get('trips/:id')
  @ApiOperation({ summary: 'Get trip by ID' })
  @ApiResponse({ status: 200, description: 'Trip details' })
  async getTripById(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getTripById(organizationId, id);
  }

  @Put('trips/:id')
  @ApiOperation({ summary: 'Update trip' })
  @ApiResponse({ status: 200, description: 'Trip updated successfully' })
  async updateTrip(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateTripDto,
  ) {
    return this.fleetManagementService.updateTrip(organizationId, id, user.id, dto);
  }

  @Post('trips/:id/start')
  @ApiOperation({ summary: 'Start trip' })
  @ApiResponse({ status: 200, description: 'Trip started successfully' })
  async startTrip(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.fleetManagementService.startTrip(organizationId, id, user.id);
  }

  @Post('trips/:id/complete')
  @ApiOperation({ summary: 'Complete trip' })
  @ApiResponse({ status: 200, description: 'Trip completed successfully' })
  async completeTrip(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.fleetManagementService.completeTrip(organizationId, id, user.id);
  }

  @Post('trips/:id/cancel')
  @ApiOperation({ summary: 'Cancel trip' })
  @ApiResponse({ status: 200, description: 'Trip cancelled successfully' })
  async cancelTrip(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() body: { reason?: string },
  ) {
    return this.fleetManagementService.cancelTrip(organizationId, id, user.id, body.reason);
  }

  @Get('trips/:id/events')
  @ApiOperation({ summary: 'Get trip events' })
  @ApiResponse({ status: 200, description: 'List of trip events' })
  async getTripEvents(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService['tripEventRepository'].find({
      where: { trip_id: id, organization_id: organizationId },
      order: { timestamp: 'ASC' },
    });
  }

  // ==================== MAINTENANCE ====================

  @Post('maintenance')
  @ApiOperation({ summary: 'Create maintenance record' })
  @ApiResponse({ status: 201, description: 'Maintenance created successfully' })
  async createMaintenance(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateMaintenanceDto,
  ) {
    return this.fleetManagementService.createMaintenance(organizationId, user.id, dto);
  }

  @Get('maintenance')
  @ApiOperation({ summary: 'Get maintenance records with filters' })
  @ApiResponse({ status: 200, description: 'List of maintenance records' })
  async getMaintenance(
    @OrganizationContext() organizationId: string,
    @Query() query: MaintenanceQueryDto,
  ) {
    return this.fleetManagementService.getMaintenance(organizationId, query);
  }

  @Get('maintenance/:id')
  @ApiOperation({ summary: 'Get maintenance by ID' })
  @ApiResponse({ status: 200, description: 'Maintenance details' })
  async getMaintenanceById(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getMaintenanceById(organizationId, id);
  }

  @Put('maintenance/:id')
  @ApiOperation({ summary: 'Update maintenance record' })
  @ApiResponse({ status: 200, description: 'Maintenance updated successfully' })
  async updateMaintenance(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateMaintenanceDto,
  ) {
    return this.fleetManagementService['maintenanceRepository'].save({
      ...(await this.fleetManagementService.getMaintenanceById(organizationId, id)),
      ...dto,
    });
  }

  @Post('maintenance/:id/complete')
  @ApiOperation({ summary: 'Complete maintenance' })
  @ApiResponse({ status: 200, description: 'Maintenance completed successfully' })
  async completeMaintenance(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateMaintenanceDto,
  ) {
    return this.fleetManagementService.completeMaintenance(organizationId, id, user.id, dto);
  }

  // ==================== FUEL TRANSACTION ====================

  @Post('fuel-transactions')
  @ApiOperation({ summary: 'Create fuel transaction' })
  @ApiResponse({ status: 201, description: 'Fuel transaction created successfully' })
  async createFuelTransaction(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateFuelTransactionDto,
  ) {
    return this.fleetManagementService.createFuelTransaction(organizationId, user.id, dto);
  }

  @Get('fuel-transactions')
  @ApiOperation({ summary: 'Get fuel transactions with filters' })
  @ApiResponse({ status: 200, description: 'List of fuel transactions' })
  async getFuelTransactions(
    @OrganizationContext() organizationId: string,
    @Query() query: FuelTransactionQueryDto,
  ) {
    return this.fleetManagementService.getFuelTransactions(organizationId, query);
  }

  // ==================== ROUTE ====================

  @Post('routes')
  @ApiOperation({ summary: 'Create route' })
  @ApiResponse({ status: 201, description: 'Route created successfully' })
  async createRoute(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateRouteDto,
  ) {
    return this.fleetManagementService.createRoute(organizationId, user.id, dto);
  }

  @Get('routes')
  @ApiOperation({ summary: 'Get routes with filters' })
  @ApiResponse({ status: 200, description: 'List of routes' })
  async getRoutes(
    @OrganizationContext() organizationId: string,
    @Query() query: RouteQueryDto,
  ) {
    return this.fleetManagementService.getRoutes(organizationId, query);
  }

  @Get('routes/:id')
  @ApiOperation({ summary: 'Get route by ID' })
  @ApiResponse({ status: 200, description: 'Route details' })
  async getRouteById(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getRouteById(organizationId, id);
  }

  @Put('routes/:id')
  @ApiOperation({ summary: 'Update route' })
  @ApiResponse({ status: 200, description: 'Route updated successfully' })
  async updateRoute(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateRouteDto,
  ) {
    return this.fleetManagementService.updateRoute(organizationId, id, user.id, dto);
  }

  // ==================== GEOFENCE ====================

  @Post('geofences')
  @ApiOperation({ summary: 'Create geofence' })
  @ApiResponse({ status: 201, description: 'Geofence created successfully' })
  async createGeofence(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateGeofenceDto,
  ) {
    return this.fleetManagementService.createGeofence(organizationId, user.id, dto);
  }

  @Get('geofences')
  @ApiOperation({ summary: 'Get geofences with filters' })
  @ApiResponse({ status: 200, description: 'List of geofences' })
  async getGeofences(
    @OrganizationContext() organizationId: string,
    @Query() query: GeofenceQueryDto,
  ) {
    return this.fleetManagementService.getGeofences(organizationId, query);
  }

  @Get('geofences/:id')
  @ApiOperation({ summary: 'Get geofence by ID' })
  @ApiResponse({ status: 200, description: 'Geofence details' })
  async getGeofenceById(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getGeofenceById(organizationId, id);
  }

  @Put('geofences/:id')
  @ApiOperation({ summary: 'Update geofence' })
  @ApiResponse({ status: 200, description: 'Geofence updated successfully' })
  async updateGeofence(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateGeofenceDto,
  ) {
    return this.fleetManagementService['geofenceRepository'].save({
      ...(await this.fleetManagementService.getGeofenceById(organizationId, id)),
      ...dto,
    });
  }

  // ==================== TRACKING ====================

  @Post('tracking')
  @ApiOperation({ summary: 'Add vehicle tracking point' })
  @ApiResponse({ status: 201, description: 'Tracking point added successfully' })
  async addVehicleTracking(
    @OrganizationContext() organizationId: string,
    @Body() dto: VehicleTrackingDto,
  ) {
    return this.fleetManagementService.addVehicleTracking(organizationId, dto);
  }

  @Get('vehicles/:id/tracking')
  @ApiOperation({ summary: 'Get vehicle tracking history' })
  @ApiResponse({ status: 200, description: 'Tracking history' })
  async getVehicleTracking(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: TrackingQueryDto,
  ) {
    return this.fleetManagementService.getVehicleTracking(organizationId, { ...query, vehicle_id: id });
  }

  @Get('vehicles/:id/latest-location')
  @ApiOperation({ summary: 'Get vehicle latest location' })
  @ApiResponse({ status: 200, description: 'Latest location' })
  async getLatestLocation(
    @OrganizationContext() organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.fleetManagementService.getLatestLocation(organizationId, id);
  }

  // ==================== DRIVER LOG ====================

  @Post('driver-logs')
  @ApiOperation({ summary: 'Create driver log' })
  @ApiResponse({ status: 201, description: 'Driver log created successfully' })
  async createDriverLog(
    @OrganizationContext() organizationId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateDriverLogDto,
  ) {
    return this.fleetManagementService.createDriverLog(organizationId, user.id, dto);
  }

  @Get('driver-logs')
  @ApiOperation({ summary: 'Get driver logs with filters' })
  @ApiResponse({ status: 200, description: 'List of driver logs' })
  async getDriverLogs(
    @OrganizationContext() organizationId: string,
    @Query() query: DriverLogQueryDto,
  ) {
    return this.fleetManagementService.getDriverLogs(organizationId, query);
  }

  // ==================== STATISTICS ====================

  @Get('stats/overview')
  @ApiOperation({ summary: 'Get fleet overview statistics' })
  @ApiResponse({ status: 200, description: 'Overview statistics' })
  async getFleetStats(
    @OrganizationContext() organizationId: string,
    @Query() query: FleetStatsDto,
  ) {
    return this.fleetManagementService.getFleetStats(organizationId, query);
  }

  @Get('stats/vehicles')
  @ApiOperation({ summary: 'Get vehicle statistics' })
  @ApiResponse({ status: 200, description: 'Vehicle statistics' })
  async getVehicleStats(
    @OrganizationContext() organizationId: string,
    @Query() query: VehicleStatsDto,
  ) {
    return this.fleetManagementService.getVehicleStats(organizationId, query);
  }

  @Get('stats/drivers')
  @ApiOperation({ summary: 'Get driver statistics' })
  @ApiResponse({ status: 200, description: 'Driver statistics' })
  async getDriverStats(
    @OrganizationContext() organizationId: string,
    @Query() query: DriverStatsDto,
  ) {
    return this.fleetManagementService.getDriverStats(organizationId, query);
  }

  @Get('stats/trips')
  @ApiOperation({ summary: 'Get trip statistics' })
  @ApiResponse({ status: 200, description: 'Trip statistics' })
  async getTripStats(
    @OrganizationContext() organizationId: string,
    @Query() query: TripStatsDto,
  ) {
    return this.fleetManagementService.getTripStats(organizationId, query);
  }

  @Get('stats/maintenance')
  @ApiOperation({ summary: 'Get maintenance statistics' })
  @ApiResponse({ status: 200, description: 'Maintenance statistics' })
  async getMaintenanceStats(
    @OrganizationContext() organizationId: string,
    @Query() query: MaintenanceStatsDto,
  ) {
    return this.fleetManagementService.getMaintenanceStats(organizationId, query);
  }

  @Get('stats/fuel')
  @ApiOperation({ summary: 'Get fuel statistics' })
  @ApiResponse({ status: 200, description: 'Fuel statistics' })
  async getFuelStats(
    @OrganizationContext() organizationId: string,
    @Query() query: FuelStatsDto,
  ) {
    return this.fleetManagementService.getFuelStats(organizationId, query);
  }

  @Get('dashboard/summary')
  @ApiOperation({ summary: 'Get fleet management dashboard summary' })
  @ApiResponse({ status: 200, description: 'Dashboard summary' })
  async getDashboardSummary(
    @OrganizationContext() organizationId: string,
    @Query('date_from') dateFrom?: string,
    @Query('date_to') dateTo?: string,
  ) {
    const [overview, vehicles, drivers, trips, maintenance, fuel] = await Promise.all([
      this.fleetManagementService.getFleetStats(organizationId, { date_from: dateFrom ? new Date(dateFrom) : undefined, date_to: dateTo ? new Date(dateTo) : undefined }),
      this.fleetManagementService.getVehicleStats(organizationId, { date_from: dateFrom ? new Date(dateFrom) : undefined, date_to: dateTo ? new Date(dateTo) : undefined }),
      this.fleetManagementService.getDriverStats(organizationId, { date_from: dateFrom ? new Date(dateFrom) : undefined, date_to: dateTo ? new Date(dateTo) : undefined }),
      this.fleetManagementService.getTripStats(organizationId, { date_from: dateFrom ? new Date(dateFrom) : undefined, date_to: dateTo ? new Date(dateTo) : undefined }),
      this.fleetManagementService.getMaintenanceStats(organizationId, { date_from: dateFrom ? new Date(dateFrom) : undefined, date_to: dateTo ? new Date(dateTo) : undefined }),
      this.fleetManagementService.getFuelStats(organizationId, { date_from: dateFrom ? new Date(dateFrom) : undefined, date_to: dateTo ? new Date(dateTo) : undefined }),
    ]);

    return {
      overview,
      vehicles,
      drivers,
      trips,
      maintenance,
      fuel,
    };
  }
}