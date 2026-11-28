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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { TransportationService, CreateCarrierDto, CreateShipmentDto, CreateTenderDto } from './transportation.service';
import * as __decoratedTypes0 from './transportation.service';
import { CarrierType, CarrierStatus, CarrierRating } from './entities/carrier.entity';
import { ShipmentMode, ShipmentStatus, ShipmentPriority, EquipmentType, TenderStatus } from './entities/shipment.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Transportation Management')
@ApiBearerAuth()
@Controller('api/v1/transportation')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TransportationController {
  constructor(private readonly transportationService: TransportationService) {}

  // ==================== CARRIER ENDPOINTS ====================

  @Post('carriers')
  @Roles('admin', 'transportation_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new carrier' })
  @ApiResponse({ status: 201, description: 'Carrier created successfully' })
  async createCarrier(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateCarrierDto,
  ) {
    return this.transportationService.createCarrier(user.organization_id, user.id, dto);
  }

  @Get('carriers')
  @Roles('admin', 'transportation_manager', 'procurement_manager', 'dispatcher', 'viewer')
  @ApiOperation({ summary: 'Get carriers with filters' })
  @ApiQuery({ name: 'status', enum: CarrierStatus, required: false })
  @ApiQuery({ name: 'carrier_type', enum: CarrierType, required: false })
  @ApiQuery({ name: 'rating', enum: CarrierRating, required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getCarriers(
    @CurrentUser() user: User,
    @Query('status') status?: CarrierStatus,
    @Query('carrier_type') carrier_type?: CarrierType,
    @Query('rating') rating?: CarrierRating,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.transportationService.getCarriers(user.organization_id, {
      status,
      carrier_type,
      rating,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('carriers/:id')
  @Roles('admin', 'transportation_manager', 'procurement_manager', 'dispatcher', 'viewer')
  @ApiOperation({ summary: 'Get carrier by ID' })
  async getCarrier(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.transportationService.getCarrier(user.organization_id, id);
  }

  @Put('carriers/:id/status')
  @Roles('admin', 'transportation_manager')
  @ApiOperation({ summary: 'Update carrier status' })
  async updateCarrierStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: CarrierStatus },
  ) {
    return this.transportationService.updateCarrierStatus(user.organization_id, id, dto.status, user.id);
  }

  @Post('carriers/:id/lanes')
  @Roles('admin', 'transportation_manager')
  @ApiOperation({ summary: 'Add lane to carrier' })
  async addCarrierLane(
    @CurrentUser() user: User,
    @Param('id') carrierId: string,
    @Body() dto: {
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
      effective_date?: string;
      expiration_date?: string;
    },
  ) {
    return this.transportationService.addCarrierLane(user.organization_id, carrierId, user.id, {
      ...dto,
      effective_date: dto.effective_date ? new Date(dto.effective_date) : undefined,
      expiration_date: dto.expiration_date ? new Date(dto.expiration_date) : undefined,
    });
  }

  @Post('carriers/:id/rates')
  @Roles('admin', 'transportation_manager')
  @ApiOperation({ summary: 'Add rate to carrier' })
  async addCarrierRate(
    @CurrentUser() user: User,
    @Param('id') carrierId: string,
    @Body() dto: {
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
      effective_date: string;
      expiration_date?: string;
    },
  ) {
    return this.transportationService.addCarrierRate(user.organization_id, carrierId, user.id, {
      ...dto,
      effective_date: new Date(dto.effective_date),
      expiration_date: dto.expiration_date ? new Date(dto.expiration_date) : undefined,
    });
  }

  @Post('carriers/:id/documents')
  @Roles('admin', 'transportation_manager')
  @ApiOperation({ summary: 'Upload carrier document' })
  async uploadCarrierDocument(
    @CurrentUser() user: User,
    @Param('id') carrierId: string,
    @Body() dto: {
      document_type: string;
      document_name: string;
      file_path: string;
      description?: string;
      issue_date?: string;
      expiration_date?: string;
    },
  ) {
    return this.transportationService.uploadCarrierDocument(user.organization_id, carrierId, user.id, {
      ...dto,
      issue_date: dto.issue_date ? new Date(dto.issue_date) : undefined,
      expiration_date: dto.expiration_date ? new Date(dto.expiration_date) : undefined,
    });
  }

  // ==================== SHIPMENT ENDPOINTS ====================

  @Post('shipments')
  @Roles('admin', 'transportation_manager', 'dispatcher', 'procurement_manager')
  @ApiOperation({ summary: 'Create a new shipment' })
  async createShipment(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateShipmentDto,
  ) {
    return this.transportationService.createShipment(user.organization_id, user.id, dto);
  }

  @Get('shipments')
  @Roles('admin', 'transportation_manager', 'dispatcher', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get shipments with filters' })
  @ApiQuery({ name: 'status', enum: ShipmentStatus, required: false })
  @ApiQuery({ name: 'shipment_mode', enum: ShipmentMode, required: false })
  @ApiQuery({ name: 'priority', enum: ShipmentPriority, required: false })
  @ApiQuery({ name: 'carrier_id', required: false })
  @ApiQuery({ name: 'origin_warehouse_id', required: false })
  @ApiQuery({ name: 'destination_warehouse_id', required: false })
  @ApiQuery({ name: 'assigned_dispatcher_id', required: false })
  @ApiQuery({ name: 'pickup_date_from', required: false })
  @ApiQuery({ name: 'pickup_date_to', required: false })
  @ApiQuery({ name: 'delivery_date_from', required: false })
  @ApiQuery({ name: 'delivery_date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getShipments(
    @CurrentUser() user: User,
    @Query('status') status?: ShipmentStatus,
    @Query('shipment_mode') shipment_mode?: ShipmentMode,
    @Query('priority') priority?: ShipmentPriority,
    @Query('carrier_id') carrier_id?: string,
    @Query('origin_warehouse_id') origin_warehouse_id?: string,
    @Query('destination_warehouse_id') destination_warehouse_id?: string,
    @Query('assigned_dispatcher_id') assigned_dispatcher_id?: string,
    @Query('pickup_date_from') pickup_date_from?: string,
    @Query('pickup_date_to') pickup_date_to?: string,
    @Query('delivery_date_from') delivery_date_from?: string,
    @Query('delivery_date_to') delivery_date_to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.transportationService.getShipments(user.organization_id, {
      status,
      shipment_mode,
      priority,
      carrier_id,
      origin_warehouse_id,
      destination_warehouse_id,
      assigned_dispatcher_id,
      pickup_date_from: pickup_date_from ? new Date(pickup_date_from) : undefined,
      pickup_date_to: pickup_date_to ? new Date(pickup_date_to) : undefined,
      delivery_date_from: delivery_date_from ? new Date(delivery_date_from) : undefined,
      delivery_date_to: delivery_date_to ? new Date(delivery_date_to) : undefined,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('shipments/:id')
  @Roles('admin', 'transportation_manager', 'dispatcher', 'procurement_manager', 'viewer')
  @ApiOperation({ summary: 'Get shipment by ID' })
  async getShipment(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.transportationService.getShipment(user.organization_id, id);
  }

  @Put('shipments/:id/status')
  @Roles('admin', 'transportation_manager', 'dispatcher')
  @ApiOperation({ summary: 'Update shipment status' })
  async updateShipmentStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: {
      status: ShipmentStatus;
      notes?: string;
      location?: { latitude: number; longitude: number; location_name: string };
    },
  ) {
    return this.transportationService.updateShipmentStatus(
      user.organization_id,
      id,
      dto.status,
      user.id,
      dto.notes,
      dto.location,
    );
  }

  @Post('shipments/:id/events')
  @Roles('admin', 'transportation_manager', 'dispatcher')
  @ApiOperation({ summary: 'Add shipment event' })
  async addShipmentEvent(
    @CurrentUser() user: User,
    @Param('id') shipmentId: string,
    @Body() dto: {
      event_type: string;
      description: string;
      details?: string;
      latitude?: number;
      longitude?: number;
      location_name?: string;
      event_date?: string;
    },
  ) {
    return this.transportationService.addShipmentEvent(user.organization_id, shipmentId, user.id, {
      ...dto,
      event_date: dto.event_date ? new Date(dto.event_date) : undefined,
    });
  }

  @Post('shipments/:id/documents')
  @Roles('admin', 'transportation_manager', 'dispatcher')
  @ApiOperation({ summary: 'Upload shipment document' })
  async uploadShipmentDocument(
    @CurrentUser() user: User,
    @Param('id') shipmentId: string,
    @Body() dto: {
      document_type: string;
      document_name: string;
      file_path: string;
      description?: string;
    },
  ) {
    return this.transportationService.uploadShipmentDocument(user.organization_id, shipmentId, user.id, dto);
  }

  // ==================== TENDER ENDPOINTS ====================

  @Post('tenders')
  @Roles('admin', 'transportation_manager', 'dispatcher')
  @ApiOperation({ summary: 'Create a new tender' })
  async createTender(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateTenderDto,
  ) {
    return this.transportationService.createTender(user.organization_id, user.id, dto);
  }

  @Post('tenders/:id/bids')
  @Roles('admin', 'transportation_manager', 'carrier')
  @ApiOperation({ summary: 'Submit bid for tender' })
  async submitBid(
    @CurrentUser() user: User,
    @Param('id') tenderId: string,
    @Body() dto: {
      carrier_id: string;
      bid_amount: number;
      transit_time_hours: number;
      rate_breakdown?: Record<string, any>;
      terms_conditions?: Record<string, any>;
      notes?: string;
    },
  ) {
    return this.transportationService.submitBid(user.organization_id, tenderId, dto.carrier_id, user.id, dto);
  }

  @Put('tenders/:id/award')
  @Roles('admin', 'transportation_manager')
  @ApiOperation({ summary: 'Award tender to carrier' })
  async awardTender(
    @CurrentUser() user: User,
    @Param('id') tenderId: string,
    @Body() dto: {
      carrier_id: string;
      awarded_rate: number;
      notes?: string;
    },
  ) {
    return this.transportationService.awardTender(user.organization_id, tenderId, user.id, dto);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics/carrier-performance/:carrierId')
  @Roles('admin', 'transportation_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Get carrier performance report' })
  @ApiQuery({ name: 'period_start', required: true })
  @ApiQuery({ name: 'period_end', required: true })
  async getCarrierPerformanceReport(
    @CurrentUser() user: User,
    @Param('carrierId') carrierId: string,
    @Query('period_start') period_start: string,
    @Query('period_end') period_end: string,
  ) {
    return this.transportationService.getCarrierPerformanceReport(
      user.organization_id,
      carrierId,
      new Date(period_start),
      new Date(period_end),
    );
  }

  @Get('analytics/shipment-metrics')
  @Roles('admin', 'transportation_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Get shipment metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getShipmentMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.transportationService.getShipmentMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('analytics/tender-metrics')
  @Roles('admin', 'transportation_manager', 'procurement_manager')
  @ApiOperation({ summary: 'Get tender metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getTenderMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.transportationService.getTenderMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }
}