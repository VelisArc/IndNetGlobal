import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser, CurrentOrg } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateWorkOrderDto, MesService } from './mes.service';
import {
  WorkOrder,
  WorkOrderStatus,
  WorkOrderType,
  WorkOrderPriority,
  Routing,
  RoutingStep,
  WorkCenter,
  WorkCenterCalendar,
  WorkOrderOperation,
  RoutingStepStatus,
  WorkOrderMaterial,
  MaterialTransaction,
  MaterialTransactionType,
  WorkOrderLabor,
  OperationLabor,
  QualityInspection,
  QualityGateStatus,
  OeeRecord,
  DowntimeEvent,
  MachineStatus,
} from './entities/mes.entity';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';

@ApiTags('Manufacturing Execution System (MES)')
@ApiBearerAuth()
@Controller('api/v1/private/mes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MesController {
  constructor(private readonly mesService: MesService) {}

  // ==================== WORK ORDERS ====================

  @Post('work-orders')
  @Roles('admin', 'production_manager', 'planner')
  @ApiOperation({ summary: 'Create a new work order' })
  @ApiResponse({ status: 201, type: WorkOrder })
  async createWorkOrder(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      type: WorkOrderType;
      productId: string;
      productVariantId?: string;
      plannedQuantity: number;
      plannedStartDate?: Date;
      plannedEndDate?: Date;
      warehouseId?: string;
      priority?: WorkOrderPriority;
      metadata?: Record<string, any>;
      customFields?: Record<string, any>;
    },
  ): Promise<WorkOrder> {
    return this.mesService.createWorkOrder(org.id, user.id, data);
  }

  @Get('work-orders')
  @Roles('admin', 'production_manager', 'planner', 'operator', 'viewer')
  @ApiOperation({ summary: 'List work orders' })
  @ApiResponse({ status: 200, type: [WorkOrder] })
  async listWorkOrders(
    @CurrentOrg() org: Organization,
    @Query('status') status?: WorkOrderStatus,
    @Query('type') type?: WorkOrderType,
    @Query('productId') productId?: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('priority') priority?: WorkOrderPriority,
    @Query('dateFrom') dateFrom?: Date,
    @Query('dateTo') dateTo?: Date,
  ): Promise<WorkOrder[]> {
    return this.mesService.listWorkOrders(org.id, { status, type, productId, warehouseId, priority, dateFrom, dateTo });
  }

  @Get('work-orders/:id')
  @Roles('admin', 'production_manager', 'planner', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get work order by ID' })
  @ApiResponse({ status: 200, type: WorkOrder })
  async getWorkOrder(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<WorkOrder> {
    return this.mesService.getWorkOrder(org.id, id);
  }

  @Patch('work-orders/:id')
  @Roles('admin', 'production_manager', 'planner')
  @ApiOperation({ summary: 'Update a draft or planned work order' })
  @ApiResponse({ status: 200, type: WorkOrder })
  async updateWorkOrder(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() updates: Partial<CreateWorkOrderDto>,
  ): Promise<WorkOrder> {
    return this.mesService.updateWorkOrder(org.id, user.id, id, updates);
  }

  @Post('work-orders/:id/release')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Release work order to production' })
  @ApiResponse({ status: 200, type: WorkOrder })
  async releaseWorkOrder(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<WorkOrder> {
    return this.mesService.releaseWorkOrder(org.id, user.id, id);
  }

  @Post('work-orders/:id/cancel')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Cancel work order' })
  @ApiResponse({ status: 200, type: WorkOrder })
  async cancelWorkOrder(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<WorkOrder> {
    const workOrder = await this.mesService.getWorkOrder(org.id, id);
    workOrder.status = WorkOrderStatus.CANCELLED;
    // In a real implementation, this would be a service method
    return workOrder;
  }

  @Post('work-orders/:id/close')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Close completed work order' })
  @ApiResponse({ status: 200, type: WorkOrder })
  async closeWorkOrder(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<WorkOrder> {
    const workOrder = await this.mesService.getWorkOrder(org.id, id);
    if (workOrder.status !== WorkOrderStatus.COMPLETED) {
      throw new Error('Only completed work orders can be closed');
    }
    workOrder.status = WorkOrderStatus.CLOSED;
    workOrder.closed_by_id = user.id;
    return workOrder;
  }

  // ==================== OPERATIONS ====================

  @Post('operations/:id/start')
  @Roles('admin', 'production_manager', 'operator')
  @ApiOperation({ summary: 'Start operation' })
  @ApiResponse({ status: 200, type: WorkOrderOperation })
  async startOperation(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<WorkOrderOperation> {
    return this.mesService.startOperation(org.id, user.id, id);
  }

  @Post('operations/:id/complete')
  @Roles('admin', 'production_manager', 'operator')
  @ApiOperation({ summary: 'Complete operation' })
  @ApiResponse({ status: 200, type: WorkOrderOperation })
  async completeOperation(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      quantity_completed: number;
      quantityScrapped?: number;
      quantityRework?: number;
      actualSetupTime?: number;
      actualRunTime?: number;
      notes?: string;
    },
  ): Promise<WorkOrderOperation> {
    return this.mesService.completeOperation(org.id, user.id, id, data);
  }

  @Get('work-orders/:id/operations')
  @Roles('admin', 'production_manager', 'planner', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get work order operations' })
  @ApiResponse({ status: 200, type: [WorkOrderOperation] })
  async getWorkOrderOperations(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<WorkOrderOperation[]> {
    // This would be a service method
    return [];
  }

  // ==================== ROUTINGS ====================

  @Post('routings')
  @Roles('admin', 'production_manager', 'process_engineer')
  @ApiOperation({ summary: 'Create a new routing' })
  @ApiResponse({ status: 201, type: Routing })
  async createRouting(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      name: string;
      description?: string;
      productId: string;
      productVariantId?: string;
      baseQuantity?: number;
      steps: Array<{
        sequence: number;
        stepNumber: string;
        name: string;
        description?: string;
        workCenterId: string;
        setupTimeMinutes?: number;
        runTimePerUnitMinutes?: number;
        queueTimeMinutes?: number;
        moveTimeMinutes?: number;
        waitTimeMinutes?: number;
        isParallel?: boolean;
        parallelGroupId?: string;
        instructions?: Record<string, any>;
        qualityRequirements?: Record<string, any>;
        toolingRequirements?: Record<string, any>;
      }>;
    },
  ): Promise<Routing> {
    return this.mesService.createRouting(org.id, user.id, data);
  }

  @Post('routings/:id/activate')
  @Roles('admin', 'production_manager', 'process_engineer')
  @ApiOperation({ summary: 'Activate routing' })
  @ApiResponse({ status: 200, type: Routing })
  async activateRouting(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
  ): Promise<Routing> {
    return this.mesService.activateRouting(org.id, user.id, id);
  }

  @Get('routings/:id')
  @Roles('admin', 'production_manager', 'process_engineer', 'planner', 'viewer')
  @ApiOperation({ summary: 'Get routing by ID' })
  @ApiResponse({ status: 200, type: Routing })
  async getRouting(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<Routing> {
    return this.mesService.getRouting(org.id, id);
  }

  @Get('products/:productId/routings')
  @Roles('admin', 'production_manager', 'process_engineer', 'planner', 'viewer')
  @ApiOperation({ summary: 'Get active routing for product' })
  @ApiResponse({ status: 200, type: Routing })
  async getActiveRoutingForProduct(
    @CurrentOrg() org: Organization,
    @Param('productId') productId: string,
  ): Promise<Routing | null> {
    const routing = await this.mesService.getActiveRoutingForProduct(org.id, productId);
    return routing || null;
  }

  // ==================== WORK CENTERS ====================

  @Post('work-centers')
  @Roles('admin', 'production_manager')
  @ApiOperation({ summary: 'Create a new work center' })
  @ApiResponse({ status: 201, type: WorkCenter })
  async createWorkCenter(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      code: string;
      name: string;
      description?: string;
      type?: string;
      capacityPerHour?: number;
      efficiencyFactor?: number;
      utilizationTarget?: number;
      warehouseId?: string;
      capabilities?: Record<string, any>;
      schedule?: Record<string, any>;
    },
  ): Promise<WorkCenter> {
    return this.mesService.createWorkCenter(org.id, user.id, data);
  }

  @Put('work-centers/:id/status')
  @Roles('admin', 'production_manager', 'operator')
  @ApiOperation({ summary: 'Update work center status' })
  @ApiResponse({ status: 200, type: WorkCenter })
  async updateWorkCenterStatus(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Body() data: { status: MachineStatus },
  ): Promise<WorkCenter> {
    return this.mesService.updateWorkCenterStatus(org.id, id, data.status);
  }

  @Get('work-centers')
  @Roles('admin', 'production_manager', 'planner', 'operator', 'viewer')
  @ApiOperation({ summary: 'List work centers' })
  @ApiResponse({ status: 200, type: [WorkCenter] })
  async listWorkCenters(
    @CurrentOrg() org: Organization,
    @Query('status') status?: MachineStatus,
  ): Promise<WorkCenter[]> {
    return this.mesService.listWorkCenters(org.id, status);
  }

  @Get('work-centers/:id')
  @Roles('admin', 'production_manager', 'planner', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get work center by ID' })
  @ApiResponse({ status: 200, type: WorkCenter })
  async getWorkCenter(@CurrentOrg() org: Organization, @Param('id') id: string): Promise<WorkCenter> {
    return this.mesService.getWorkCenter(org.id, id);
  }

  // ==================== MATERIAL TRANSACTIONS ====================

  @Post('material-transactions')
  @Roles('admin', 'production_manager', 'operator', 'warehouse_operator')
  @ApiOperation({ summary: 'Create material transaction' })
  @ApiResponse({ status: 201, type: MaterialTransaction })
  async createMaterialTransaction(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      workOrderId?: string;
      operationId?: string;
      productId: string;
      warehouseId: string;
      toWarehouseId?: string;
      inventoryItemId?: string;
      transactionType: MaterialTransactionType;
      quantity: number;
      unitCost?: number;
      referenceNumber?: string;
      notes?: string;
    },
  ): Promise<MaterialTransaction> {
    return this.mesService.createMaterialTransaction(org.id, user.id, data);
  }

  @Get('work-orders/:id/material-transactions')
  @Roles('admin', 'production_manager', 'planner', 'operator', 'viewer')
  @ApiOperation({ summary: 'Get material transactions for work order' })
  @ApiResponse({ status: 200, type: [MaterialTransaction] })
  async getWorkOrderMaterialTransactions(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<MaterialTransaction[]> {
    return this.mesService.getWorkOrderMaterialTransactions(org.id, id);
  }

  // ==================== LABOR TRACKING ====================

  @Post('labor')
  @Roles('admin', 'production_manager', 'operator')
  @ApiOperation({ summary: 'Record labor hours' })
  @ApiResponse({ status: 201, type: WorkOrderLabor })
  async recordLabor(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      workOrderId?: string;
      operationId?: string;
      userId: string;
      date: Date;
      hoursWorked: number;
      overtimeHours?: number;
      hourlyRate?: number;
      activity?: string;
    },
  ): Promise<WorkOrderLabor | OperationLabor> {
    return this.mesService.recordLabor(org.id, user.id, data);
  }

  // ==================== QUALITY INSPECTIONS ====================

  @Post('quality-inspections')
  @Roles('admin', 'production_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Create quality inspection' })
  @ApiResponse({ status: 201, type: QualityInspection })
  async createQualityInspection(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Body()
    data: {
      workOrderId?: string;
      operationId?: string;
      inspectionNumber: string;
      name: string;
      description?: string;
      criteria: Record<string, any>;
      sampleSize: number;
      inspectorId?: string;
    },
  ): Promise<QualityInspection> {
    return this.mesService.createQualityInspection(org.id, user.id, data);
  }

  @Post('quality-inspections/:id/perform')
  @Roles('admin', 'production_manager', 'quality_inspector')
  @ApiOperation({ summary: 'Perform quality inspection' })
  @ApiResponse({ status: 200, type: QualityInspection })
  async performQualityInspection(
    @CurrentOrg() org: Organization,
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      results: Record<string, any>;
      passedQuantity: number;
      failedQuantity: number;
      status: QualityGateStatus;
      notes?: string;
    },
  ): Promise<QualityInspection> {
    return this.mesService.performQualityInspection(org.id, user.id, id, data);
  }

  @Get('work-orders/:id/quality-inspections')
  @Roles('admin', 'production_manager', 'quality_inspector', 'viewer')
  @ApiOperation({ summary: 'Get quality inspections for work order' })
  @ApiResponse({ status: 200, type: [QualityInspection] })
  async getWorkOrderQualityInspections(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
  ): Promise<QualityInspection[]> {
    return this.mesService.getWorkOrderQualityInspections(org.id, id);
  }

  // ==================== OEE & DOWNTIME ====================

  @Post('oee')
  @Roles('admin', 'production_manager', 'operator')
  @ApiOperation({ summary: 'Record OEE data' })
  @ApiResponse({ status: 201, type: OeeRecord })
  async recordOee(
    @CurrentOrg() org: Organization,
    @Body()
    data: {
      work_center_id: string;
      date: Date;
      plannedProductionTime: number;
      actualProductionTime: number;
      downtime: number;
      idealRunTime: number;
      totalCount: number;
      goodCount: number;
      qualityCount: number;
      downtimeReasons?: Record<string, any>;
    },
  ): Promise<OeeRecord> {
    return this.mesService.recordOee(org.id, data);
  }

  @Post('downtime')
  @Roles('admin', 'production_manager', 'operator')
  @ApiOperation({ summary: 'Record downtime event' })
  @ApiResponse({ status: 201, type: DowntimeEvent })
  async recordDowntime(
    @CurrentOrg() org: Organization,
    @Body()
    data: {
      work_center_id: string;
      operationId?: string;
      reasonCode: string;
      reasonDescription: string;
      notes?: string;
      startTime: Date;
      endTime?: Date;
      isPlanned?: boolean;
    },
  ): Promise<DowntimeEvent> {
    return this.mesService.recordDowntime(org.id, data);
  }

  @Get('work-centers/:id/oee')
  @Roles('admin', 'production_manager', 'planner', 'viewer')
  @ApiOperation({ summary: 'Get OEE report for work center' })
  @ApiResponse({ status: 200, type: [OeeRecord] })
  async getOeeReport(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Query('dateFrom') dateFrom: Date,
    @Query('dateTo') dateTo: Date,
  ): Promise<OeeRecord[]> {
    return this.mesService.getOeeReport(org.id, id, dateFrom, dateTo);
  }

  @Get('work-centers/:id/downtime')
  @Roles('admin', 'production_manager', 'planner', 'viewer')
  @ApiOperation({ summary: 'Get downtime events for work center' })
  @ApiResponse({ status: 200, type: [DowntimeEvent] })
  async getDowntimeEvents(
    @CurrentOrg() org: Organization,
    @Param('id') id: string,
    @Query('dateFrom') dateFrom?: Date,
    @Query('dateTo') dateTo?: Date,
  ): Promise<DowntimeEvent[]> {
    return this.mesService.getDowntimeEvents(org.id, id, dateFrom, dateTo);
  }
}
