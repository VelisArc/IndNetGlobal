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
import { ManufacturingService, CreateWorkOrderDto, CreateWorkOrderOperationDto, CreateWorkCenterDto, CreateRoutingDto, CreateProductionScheduleDto, ScheduleWorkOrdersDto } from './manufacturing.service';
import * as __decoratedTypes0 from './manufacturing.service';
import { WorkOrderStatus, WorkOrderType, WorkOrderPriority } from './entities/work-order.entity';
import { WorkCenterStatus, WorkCenterType } from './entities/work-center.entity';
import { RoutingStatus, RoutingType } from './entities/routing.entity';
import { ScheduleStatus, ScheduleType } from './entities/production-schedule.entity';
import { OperationStatus, OperationType } from './entities/work-order-operation.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

@ApiTags('Manufacturing')
@ApiBearerAuth()
@Controller('api/v1/manufacturing')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ManufacturingController {
  constructor(private readonly manufacturingService: ManufacturingService) {}

  // ==================== WORK ORDER ENDPOINTS ====================

  @Post('work-orders')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator')
  @ApiOperation({ summary: 'Create a new work order' })
  @ApiResponse({ status: 201, description: 'Work order created successfully' })
  async createWorkOrder(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateWorkOrderDto,
  ) {
    return this.manufacturingService.createWorkOrder(user.organization_id, user.id, dto);
  }

  @Get('work-orders')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator', 'viewer')
  @ApiOperation({ summary: 'Get work orders with filters' })
  @ApiQuery({ name: 'status', enum: WorkOrderStatus, required: false })
  @ApiQuery({ name: 'type', enum: WorkOrderType, required: false })
  @ApiQuery({ name: 'priority', enum: WorkOrderPriority, required: false })
  @ApiQuery({ name: 'product_id', required: false })
  @ApiQuery({ name: 'warehouse_id', required: false })
  @ApiQuery({ name: 'assigned_to_id', required: false })
  @ApiQuery({ name: 'date_from', required: false })
  @ApiQuery({ name: 'date_to', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getWorkOrders(
    @CurrentUser() user: User,
    @Query('status') status?: WorkOrderStatus,
    @Query('type') type?: WorkOrderType,
    @Query('priority') priority?: WorkOrderPriority,
    @Query('product_id') product_id?: string,
    @Query('warehouse_id') warehouse_id?: string,
    @Query('assigned_to_id') assigned_to_id?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.manufacturingService.getWorkOrders(user.organization_id, {
      status,
      type,
      priority,
      product_id,
      warehouse_id,
      assigned_to_id,
      date_from: date_from ? new Date(date_from) : undefined,
      date_to: date_to ? new Date(date_to) : undefined,
      page: page || 1,
      limit: limit || 20,
    });
  }

  @Get('work-orders/:id')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator', 'viewer')
  @ApiOperation({ summary: 'Get work order by ID' })
  async getWorkOrder(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.manufacturingService.getWorkOrder(user.organization_id, id);
  }

  @Put('work-orders/:id/status')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator')
  @ApiOperation({ summary: 'Update work order status' })
  async updateWorkOrderStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: WorkOrderStatus; notes?: string },
  ) {
    return this.manufacturingService.updateWorkOrderStatus(user.organization_id, id, dto.status, user.id, dto.notes);
  }

  @Post('work-orders/:workOrderId/operations/:operationId/production')
  @Roles('admin', 'production_manager', 'production_operator')
  @ApiOperation({ summary: 'Record production for an operation' })
  async recordProduction(
    @CurrentUser() user: User,
    @Param('workOrderId') workOrderId: string,
    @Param('operationId') operationId: string,
    @Body() dto: {
      completed_quantity: number;
      scrap_quantity?: number;
      rework_quantity?: number;
      actual_start_date?: string;
      actual_end_date?: string;
      labor_hours?: number;
      notes?: string;
    },
  ) {
    return this.manufacturingService.recordProduction(user.organization_id, workOrderId, operationId, user.id, {
      ...dto,
      actual_start_date: dto.actual_start_date ? new Date(dto.actual_start_date) : undefined,
      actual_end_date: dto.actual_end_date ? new Date(dto.actual_end_date) : undefined,
    });
  }

  @Post('work-orders/:id/operations')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Add operation to work order' })
  async addOperation(
    @CurrentUser() user: User,
    @Param('id') workOrderId: string,
    @Body() dto: __decoratedTypes0.CreateWorkOrderOperationDto,
  ) {
    return this.manufacturingService.addOperationToWorkOrder(user.organization_id, workOrderId, user.id, dto);
  }

  // ==================== WORK CENTER ENDPOINTS ====================

  @Post('work-centers')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Create a new work center' })
  async createWorkCenter(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateWorkCenterDto,
  ) {
    return this.manufacturingService.createWorkCenter(user.organization_id, user.id, dto);
  }

  @Get('work-centers')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator', 'viewer')
  @ApiOperation({ summary: 'Get work centers with filters' })
  @ApiQuery({ name: 'status', enum: WorkCenterStatus, required: false })
  @ApiQuery({ name: 'type', enum: WorkCenterType, required: false })
  @ApiQuery({ name: 'warehouse_id', required: false })
  @ApiQuery({ name: 'is_schedulable', required: false, type: Boolean })
  async getWorkCenters(
    @CurrentUser() user: User,
    @Query('status') status?: WorkCenterStatus,
    @Query('type') type?: WorkCenterType,
    @Query('warehouse_id') warehouse_id?: string,
    @Query('is_schedulable') is_schedulable?: boolean,
  ) {
    return this.manufacturingService.getWorkCenters(user.organization_id, {
      status,
      type,
      warehouse_id,
      is_schedulable,
    });
  }

  @Get('work-centers/:id')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator', 'viewer')
  @ApiOperation({ summary: 'Get work center by ID' })
  async getWorkCenter(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.manufacturingService.getWorkCenter(user.organization_id, id);
  }

  @Put('work-centers/:id/status')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Update work center status' })
  async updateWorkCenterStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: { status: WorkCenterStatus },
  ) {
    return this.manufacturingService.updateWorkCenterStatus(user.organization_id, id, dto.status, user.id);
  }

  // ==================== ROUTING ENDPOINTS ====================

  @Post('routings')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Create a new routing' })
  async createRouting(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateRoutingDto,
  ) {
    return this.manufacturingService.createRouting(user.organization_id, user.id, dto);
  }

  @Get('routings/:id')
  @Roles('admin', 'production_manager', 'production_planner', 'production_operator', 'viewer')
  @ApiOperation({ summary: 'Get routing by ID' })
  async getRouting(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.manufacturingService.getRouting(user.organization_id, id);
  }

  @Put('routings/:id/activate')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Activate a routing' })
  async activateRouting(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.manufacturingService.activateRouting(user.organization_id, id, user.id);
  }

  // ==================== PRODUCTION SCHEDULE ENDPOINTS ====================

  @Post('schedules')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Create a new production schedule' })
  async createProductionSchedule(
    @CurrentUser() user: User,
    @Body() dto: __decoratedTypes0.CreateProductionScheduleDto,
  ) {
    return this.manufacturingService.createProductionSchedule(user.organization_id, user.id, dto);
  }

  @Post('schedules/:id/schedule-work-orders')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Schedule work orders on a production schedule' })
  async scheduleWorkOrders(
    @CurrentUser() user: User,
    @Param('id') scheduleId: string,
    @Body() dto: __decoratedTypes0.ScheduleWorkOrdersDto,
  ) {
    return this.manufacturingService.scheduleWorkOrders(user.organization_id, user.id, {
      ...dto,
      schedule_id: scheduleId,
    });
  }

  @Put('schedules/:id/publish')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Publish a production schedule' })
  async publishSchedule(
    @CurrentUser() user: User,
    @Param('id') id: string,
  ) {
    return this.manufacturingService.publishSchedule(user.organization_id, id, user.id);
  }

  // ==================== ANALYTICS ENDPOINTS ====================

  @Get('analytics/work-order-metrics')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Get work order metrics' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getWorkOrderMetrics(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.manufacturingService.getWorkOrderMetrics(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('analytics/work-center-utilization')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Get work center utilization' })
  @ApiQuery({ name: 'date_from', required: true })
  @ApiQuery({ name: 'date_to', required: true })
  async getWorkCenterUtilization(
    @CurrentUser() user: User,
    @Query('date_from') date_from: string,
    @Query('date_to') date_to: string,
  ) {
    return this.manufacturingService.getWorkCenterUtilization(
      user.organization_id,
      new Date(date_from),
      new Date(date_to),
    );
  }

  @Get('capacity/requirements')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Get capacity requirements' })
  @ApiQuery({ name: 'work_center_id', required: true })
  @ApiQuery({ name: 'period_start', required: true })
  @ApiQuery({ name: 'period_end', required: true })
  async getCapacityRequirements(
    @CurrentUser() user: User,
    @Query('work_center_id') work_center_id: string,
    @Query('period_start') period_start: string,
    @Query('period_end') period_end: string,
  ) {
    return this.manufacturingService.getCapacityRequirements(
      user.organization_id,
      work_center_id,
      new Date(period_start),
      new Date(period_end),
    );
  }

  @Post('capacity/calculate-load')
  @Roles('admin', 'production_manager', 'production_planner')
  @ApiOperation({ summary: 'Calculate capacity load for period' })
  async calculateCapacityLoad(
    @CurrentUser() user: User,
    @Body() dto: { period_start: string; period_end: string },
  ) {
    return this.manufacturingService.calculateCapacityLoad(
      user.organization_id,
      new Date(dto.period_start),
      new Date(dto.period_end),
    );
  }
}