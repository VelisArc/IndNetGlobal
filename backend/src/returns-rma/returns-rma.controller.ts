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
import { ReturnsRmaService, CreateRMADto, CreateRMALineDto, ProcessRMADto } from './returns-rma.service';
import * as __decoratedTypes0 from './returns-rma.service';
import { RMAType, RMAStatus, ReturnReason, DispositionAction, RefundType, WarrantyType, WarrantyStatus, RecallStatus, RecallClass, RMAShipmentType, RMAShipmentStatus } from './entities/rma.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Returns & RMA')
@ApiBearerAuth()
@Controller('api/v1/returns-rma')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReturnsRmaController {
  constructor(private readonly rmaService: ReturnsRmaService) {}

  // ==================== RMA ENDPOINTS ====================

  @Post('rmas')
  @Roles('admin', 'returns_manager', 'customer_service', 'quality_manager')
  @ApiOperation({ summary: 'Create a new RMA' })
  async createRMA(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateRMADto,
  ) {
    return this.rmaService.createRMA(user.organization_id, user.id, dto);
  }

  @Get('rmas')
  @Roles('admin', 'returns_manager', 'customer_service', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get RMAs with filters' })
  @ApiQuery({ name: 'status', enum: RMAStatus, required: false })
  @ApiQuery({ name: 'rma_type', enum: RMAType, required: false })
  @ApiQuery({ name: 'customer_id', required: false })
  @ApiQuery({ name: 'supplier_id', required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'assigned_to_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getRMAs(
    @CurrentUser() user: User,
    @Query('status') status?: RMAStatus,
    @Query('rma_type') rma_type?: RMAType,
    @Query('customer_id') customer_id?: string,
    @Query('supplier_id') supplier_id?: string,
    @Query('product_id') product_id?: string,
    @Query('assigned_to_id') assigned_to_id?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.rmaService.getRMAs(user.organization_id, {
      status,
      rma_type,
      customer_id,
      supplier_id,
      product_id,
      assigned_to_id,
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('rmas/:id')
  @Roles('admin', 'returns_manager', 'customer_service', 'quality_manager', 'viewer')
  @ApiOperation({ summary: 'Get RMA by ID' })
  async getRMA(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.rmaService.getRMA(user.organization_id, id);
  }

  @Put('rmas/:id/process')
  @Roles('admin', 'returns_manager', 'customer_service', 'quality_manager')
  @ApiOperation({ summary: 'Process RMA action' })
  async processRMA(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: __decoratedTypes0.ProcessRMADto,
  ) {
    return this.rmaService.processRMA(user.organization_id, {
      ...dto,
      rma_id: id,
      userId: user.id,
    });
  }

  @Post('rmas/:id/lines')
  @Roles('admin', 'returns_manager', 'customer_service')
  @ApiOperation({ summary: 'Add line to RMA' })
  async addRMALine(
    @CurrentUser() user: User,
    @Param('id') rmaId: string,
    @Body() dto: __decoratedTypes0.CreateRMALineDto,
  ) {
    return this.rmaService.addRMALine(user.organization_id, user.id, {
      ...dto,
      rma_id: rmaId,
    });
  }

  @Post('rmas/:id/shipments')
  @Roles('admin', 'returns_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create RMA shipment' })
  async createRMAShipment(
    @CurrentUser() user: User,
    @Param('id') rmaId: string,
    @Body() dto: {
      shipment_type: RMAShipmentType;
      shipment_id?: string;
      tracking_number?: string;
      carrier?: string;
      ship_date?: string;
      expected_delivery_date?: string;
      shipping_cost?: number;
    },
  ) {
    return this.rmaService.createRMAShipment(user.organization_id, user.id, {
      ...dto,
      rma_id: rmaId,
      ship_date: dto.ship_date ? new Date(dto.ship_date) : undefined,
      expected_delivery_date: dto.expected_delivery_date ? new Date(dto.expected_delivery_date) : undefined,
    });
  }

  @Put('shipments/:shipmentId/status')
  @Roles('admin', 'returns_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Update RMA shipment status' })
  async updateShipmentStatus(
    @CurrentUser() user: User,
    @Param('shipmentId') shipmentId: string,
    @Body() dto: {
      status: RMAShipmentStatus;
      actual_delivery_date?: string;
    },
  ) {
    return this.rmaService.updateShipmentStatus(user.organization_id, shipmentId, dto.status, user.id, dto.actual_delivery_date ? new Date(dto.actual_delivery_date) : undefined);
  }

  @Post('rmas/:id/credits')
  @Roles('admin', 'returns_manager', 'finance_manager')
  @ApiOperation({ summary: 'Create RMA credit' })
  async createCredit(
    @CurrentUser() user: User,
    @Param('id') rmaId: string,
    @Body() dto: {
      credit_number?: string;
      amount: number;
      currency?: string;
      issue_date?: string;
      expiry_date?: string;
      applied_to_invoice_id?: string;
    },
  ) {
    return this.rmaService.createCredit(user.organization_id, user.id, {
      ...dto,
      rma_id: rmaId,
      issue_date: dto.issue_date ? new Date(dto.issue_date) : undefined,
      expiry_date: dto.expiry_date ? new Date(dto.expiry_date) : undefined,
    });
  }

  // ==================== WARRANTY ENDPOINTS ====================

  @Post('warranties')
  @Roles('admin', 'returns_manager', 'customer_service')
  @ApiOperation({ summary: 'Create a warranty' })
  async createWarranty(
    @CurrentUser() user: User,
    @Body() dto: {
      warranty_type: WarrantyType;
      product_id: string;
      product_variant_id?: string;
      serial_number?: string;
      customer_id?: string;
      customer_name?: string;
      original_order_id?: string;
      start_date: string;
      end_date: string;
      duration_months: number;
      coverage_details?: Record<string, any>;
      exclusions?: Record<string, any>;
      terms_conditions?: Record<string, any>;
      price?: number;
      currency?: string;
      is_transferable?: boolean;
    },
  ) {
    return this.rmaService.createWarranty(user.organization_id, user.id, {
      ...dto,
      start_date: new Date(dto.start_date),
      end_date: new Date(dto.end_date),
    });
  }

  @Get('warranties')
  @Roles('admin', 'returns_manager', 'customer_service', 'viewer')
  @ApiOperation({ summary: 'Get warranties' })
  @ApiQuery({ name: 'status', enum: WarrantyStatus, required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'customer_id', required: false })
  async getWarranties(
    @CurrentUser() user: User,
    @Query('status') status?: WarrantyStatus,
    @Query('product_id') product_id?: string,
    @Query('customer_id') customer_id?: string,
  ) {
    return this.rmaService.getWarranties(user.organization_id, { status, product_id, customer_id });
  }

  @Get('warranties/:id')
  @Roles('admin', 'returns_manager', 'customer_service', 'viewer')
  @ApiOperation({ summary: 'Get warranty by ID' })
  async getWarranty(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.rmaService.getWarranty(user.organization_id, id);
  }

  // ==================== RECALL ENDPOINTS ====================

  @Post('recalls')
  @Roles('admin', 'quality_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Create a recall' })
  async createRecall(
    @CurrentUser() user: User,
    @Body() dto: {
      title: string;
      description?: string;
      recall_class: RecallClass;
      product_id: string;
      product_variant_id?: string;
      affected_serial_numbers?: string[];
      affected_lot_numbers?: string[];
      total_units_affected: number;
      estimated_cost?: number;
      root_cause?: Record<string, any>;
      corrective_action?: Record<string, any>;
      communication_plan?: Record<string, any>;
      regulatory_notifications?: Record<string, any>;
    },
  ) {
    return this.rmaService.createRecall(user.organization_id, user.id, dto);
  }

  @Get('recalls')
  @Roles('admin', 'quality_manager', 'compliance_officer', 'viewer')
  @ApiOperation({ summary: 'Get recalls' })
  @ApiQuery({ name: 'status', enum: RecallStatus, required: false })
  async getRecalls(
    @CurrentUser() user: User,
    @Query('status') status?: RecallStatus,
  ) {
    return this.rmaService.getRecalls(user.organization_id, status);
  }

  @Get('recalls/:id')
  @Roles('admin', 'quality_manager', 'compliance_officer', 'viewer')
  @ApiOperation({ summary: 'Get recall by ID' })
  async getRecall(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.rmaService.getRecall(user.organization_id, id);
  }

  @Put('recalls/:id/status')
  @Roles('admin', 'quality_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Update recall status' })
  async updateRecallStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: RecallStatus },
  ) {
    return this.rmaService.updateRecallStatus(user.organization_id, id, dto.status, user.id);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics/rma-metrics')
  @Roles('admin', 'returns_manager', 'customer_service', 'quality_manager')
  @ApiOperation({ summary: 'Get RMA metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getRMAMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.rmaService.getRMAMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('analytics/recall-metrics')
  @Roles('admin', 'quality_manager', 'compliance_officer')
  @ApiOperation({ summary: 'Get recall metrics' })
  async getRecallMetrics(
    @CurrentUser() user: User,
  ) {
    return this.rmaService.getRecallMetrics(user.organization_id);
  }
}
