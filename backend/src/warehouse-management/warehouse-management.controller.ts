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
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { WarehouseManagementService } from './warehouse-management.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgScopeGuard } from '../guards/org-scope.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../iam/entities/user.entity';

import {
  WarehouseType,
  WarehouseStatus,
  ZoneType,
  LocationType,
  InventoryStatus,
  MovementType,
  WaveStatus,
  TaskType,
  TaskStatus,
  EquipmentType,
} from './entities';

@ApiTags('Warehouse Management')
@ApiBearerAuth()
@Controller('api/v1/private/warehouse-management')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class WarehouseManagementController {
  constructor(private readonly service: WarehouseManagementService) {}

  // ==================== WAREHOUSE MANAGEMENT ====================

  @Post('warehouses')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create warehouse' })
  async createWarehouse(
    @CurrentUser() user: User,
    @Body()
    data: {
      code: string;
      name: string;
      description?: string;
      type: WarehouseType;
      address: any;
      contact?: any;
      operatingHours?: any;
      capacity?: any;
      features?: any;
      sla?: any;
      integrations?: any;
      managerId?: string;
    },
  ) {
    return this.service.createWarehouse(user.organization_id, user.id, data);
  }

  @Get('warehouses')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List warehouses' })
  async getWarehouses(
    @CurrentUser() user: User,
    @Query('status') status?: WarehouseStatus,
    @Query('type') type?: WarehouseType,
    @Query('managerId') managerId?: string,
  ) {
    return this.service.getWarehouses(user.organization_id, { status, type, managerId });
  }

  @Get('warehouses/:id')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get warehouse by ID' })
  async getWarehouseById(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.getWarehouseById(user.organization_id, id);
  }

  @Put('warehouses/:id')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Update warehouse' })
  async updateWarehouse(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: any,
  ) {
    return this.service.updateWarehouse(user.organization_id, user.id, id, data);
  }

  @Delete('warehouses/:id')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Decommission a warehouse while retaining its history' })
  async deleteWarehouse(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.decommissionWarehouse(user.organization_id, user.id, id);
  }

  // ==================== ZONE MANAGEMENT ====================

  @Post('warehouses/:warehouseId/zones')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create zone' })
  async createZone(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body()
    data: {
      code: string;
      name: string;
      description?: string;
      type: ZoneType;
      boundaries?: any;
      capacity?: any;
      environment?: any;
      allowedProducts?: any;
      equipment?: any;
      priority?: number;
    },
  ) {
    return this.service.createZone(user.organization_id, user.id, warehouseId, data);
  }

  @Get('warehouses/:warehouseId/zones')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List zones' })
  async getZones(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('type') type?: ZoneType,
    @Query('isActive') isActive?: string,
  ) {
    return this.service.getZones(user.organization_id, warehouseId, {
      type,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
    });
  }

  @Put('zones/:id')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Update zone' })
  async updateZone(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() data: any,
  ) {
    return this.service.updateZone(user.organization_id, id, data);
  }

  // ==================== LOCATION MANAGEMENT ====================

  @Post('locations')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create location' })
  async createLocation(
    @CurrentUser() user: User,
    @Body()
    data: {
      warehouseId: string;
      zoneId?: string;
      code: string;
      name?: string;
      type: LocationType;
      coordinates?: any;
      dimensions?: any;
      constraints?: any;
      isPickable?: boolean;
      isReplenishable?: boolean;
    },
  ) {
    return this.service.createLocation(user.organization_id, user.id, data);
  }

  @Get('warehouses/:warehouseId/locations')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List locations' })
  async getLocations(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('zoneId') zoneId?: string,
    @Query('type') type?: LocationType,
    @Query('isActive') isActive?: string,
    @Query('isPickable') isPickable?: string,
  ) {
    return this.service.getLocations(user.organization_id, warehouseId, {
      zoneId,
      type,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
      isPickable: isPickable !== undefined ? isPickable === 'true' : undefined,
    });
  }

  @Get('warehouses/:warehouseId/locations/:id')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get location by ID' })
  async getLocationById(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Param('id') id: string,
  ) {
    return this.service.getLocationById(user.organization_id, warehouseId, id);
  }

  // ==================== INVENTORY MANAGEMENT ====================

  @Post('inventory/receive')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'receiving_clerk')
  @ApiOperation({ summary: 'Receive inventory' })
  async receiveInventory(
    @CurrentUser() user: User,
    @Body()
    data: {
      warehouseId: string;
      locationId?: string;
      productId: string;
      quantity: number;
      uom: string;
      lotNumber?: string;
      serialNumber?: string;
      status?: InventoryStatus;
      receivedDate?: Date;
      expiryDate?: Date;
      manufactureDate?: Date;
      supplierInfo?: any;
      quality?: any;
      cost?: any;
      referenceId?: string;
      referenceType?: string;
      referenceNumber?: string;
    },
  ) {
    return this.service.receiveInventory(user.organization_id, user.id, data);
  }

  @Post('inventory/putaway')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'putaway_clerk')
  @ApiOperation({ summary: 'Putaway inventory' })
  async putawayInventory(
    @CurrentUser() user: User,
    @Body()
    data: {
      inventoryId: string;
      toLocationId: string;
      quantity: number;
    },
  ) {
    return this.service.putawayInventory(user.organization_id, user.id, data);
  }

  @Post('inventory/pick')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'picker')
  @ApiOperation({ summary: 'Pick inventory' })
  async pickInventory(
    @CurrentUser() user: User,
    @Body()
    data: {
      warehouseId: string;
      productId: string;
      quantity: number;
      uom: string;
      fromLocationId?: string;
      lotNumber?: string;
      serialNumber?: string;
      orderId?: string;
      orderLineId?: string;
      taskId?: string;
    },
  ) {
    return this.service.pickInventory(user.organization_id, user.id, data);
  }

  @Post('inventory/ship')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'shipping_clerk')
  @ApiOperation({ summary: 'Ship inventory' })
  async shipInventory(
    @CurrentUser() user: User,
    @Body()
    data: {
      warehouseId: string;
      movementId: string;
      carrier?: string;
      trackingNumber?: string;
    },
  ) {
    return this.service.shipInventory(user.organization_id, user.id, data);
  }

  @Post('inventory/adjust')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'inventory_controller')
  @ApiOperation({ summary: 'Adjust inventory' })
  async adjustInventory(
    @CurrentUser() user: User,
    @Body()
    data: {
      warehouseId: string;
      productId: string;
      locationId?: string;
      lotNumber?: string;
      serialNumber?: string;
      adjustmentType: 'increase' | 'decrease';
      quantity: number;
      uom: string;
      reason: string;
      referenceId?: string;
      referenceType?: string;
      referenceNumber?: string;
    },
  ) {
    return this.service.adjustInventory(user.organization_id, user.id, data);
  }

  @Post('inventory/transfer')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Transfer inventory between warehouses' })
  async transferInventory(
    @CurrentUser() user: User,
    @Body()
    data: {
      fromWarehouseId: string;
      toWarehouseId: string;
      productId: string;
      quantity: number;
      uom: string;
      fromLocationId?: string;
      toLocationId?: string;
      lotNumber?: string;
      serialNumber?: string;
      referenceId?: string;
      referenceType?: string;
      referenceNumber?: string;
    },
  ) {
    return this.service.transferInventory(user.organization_id, user.id, data);
  }

  @Get('warehouses/:warehouseId/inventory')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer', 'inventory_controller')
  @ApiOperation({ summary: 'Get inventory' })
  async getInventory(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('productId') productId?: string,
    @Query('locationId') locationId?: string,
    @Query('status') status?: InventoryStatus,
    @Query('lotNumber') lotNumber?: string,
  ) {
    return this.service.getInventory(user.organization_id, warehouseId, { productId, locationId, status, lotNumber });
  }

  // ==================== MOVEMENT HISTORY ====================

  @Get('warehouses/:warehouseId/movements')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get movement history' })
  async getMovements(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('movementType') movementType?: MovementType,
    @Query('productId') productId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getMovements(user.organization_id, warehouseId, {
      movementType,
      productId,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== WAVE MANAGEMENT ====================

  @Post('warehouses/:warehouseId/waves')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create wave' })
  async createWave(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body()
    data: {
      name?: string;
      criteria: any;
    },
  ) {
    return this.service.createWave(user.organization_id, user.id, { warehouseId, ...data });
  }

  @Post('waves/:id/release')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Release wave' })
  async releaseWave(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.releaseWave(user.organization_id, id, user.id);
  }

  @Get('warehouses/:warehouseId/waves')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List waves' })
  async getWaves(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('status') status?: WaveStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getWaves(user.organization_id, warehouseId, {
      status,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== TASK MANAGEMENT ====================

  @Post('tasks')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create task' })
  async createTask(
    @CurrentUser() user: User,
    @Body()
    data: {
      warehouseId: string;
      waveId?: string;
      taskType: TaskType;
      orderId?: string;
      orderLineId?: string;
      productId: string;
      fromLocationId?: string;
      toLocationId?: string;
      lotNumber?: string;
      quantity: number;
      uom: string;
      priority?: number;
      assignedToId?: string;
      verification?: any;
    },
  ) {
    return this.service.createTask(user.organization_id, user.id, data);
  }

  @Post('tasks/:id/assign')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Assign task' })
  async assignTask(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body('assignedToId') assignedToId: string,
  ) {
    return this.service.assignTask(user.organization_id, id, user.id, assignedToId);
  }

  @Post('tasks/:id/start')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'picker', 'packer')
  @ApiOperation({ summary: 'Start task' })
  async startTask(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.startTask(user.organization_id, id, user.id);
  }

  @Post('tasks/:id/complete')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'picker', 'packer')
  @ApiOperation({ summary: 'Complete task' })
  async completeTask(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body()
    data: {
      actualQuantity?: number;
      verification?: any;
      exceptions?: any;
    },
  ) {
    return this.service.completeTask(user.organization_id, id, user.id, data);
  }

  @Get('warehouses/:warehouseId/tasks')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List tasks' })
  async getTasks(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('waveId') waveId?: string,
    @Query('assignedToId') assignedToId?: string,
    @Query('taskType') taskType?: TaskType,
    @Query('status') status?: TaskStatus,
  ) {
    return this.service.getTasks(user.organization_id, warehouseId, { waveId, assignedToId, taskType, status });
  }

  // ==================== EQUIPMENT MANAGEMENT ====================

  @Post('warehouses/:warehouseId/equipment')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create equipment' })
  async createEquipment(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body()
    data: {
      code: string;
      name: string;
      type: EquipmentType;
      model?: string;
      serialNumber?: string;
      purchaseDate?: Date;
      warrantyExpiry?: Date;
      specifications?: any;
      maintenanceSchedule?: any,
    },
  ) {
    return this.service.createEquipment(user.organization_id, user.id, { warehouseId, ...data });
  }

  @Get('warehouses/:warehouseId/equipment')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List equipment' })
  async getEquipment(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('type') type?: EquipmentType,
    @Query('status') status?: string,
  ) {
    return this.service.getEquipment(user.organization_id, warehouseId, { type, status });
  }

  // ==================== LABOR TRACKING ====================

  @Post('warehouses/:warehouseId/labor')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'supervisor')
  @ApiOperation({ summary: 'Record labor' })
  async recordLabor(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body()
    data: {
      userId: string;
      date: Date;
      shifts: any;
      productivity: any;
      quality?: any;
      safety?: any;
      overtimeMinutes?: number,
    },
  ) {
    return this.service.recordLabor(user.organization_id, user.id, { warehouseId, ...data });
  }

  @Get('warehouses/:warehouseId/labor')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'supervisor', 'hr_viewer')
  @ApiOperation({ summary: 'Get labor records' })
  async getLaborRecords(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('userId') userId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getLaborRecords(user.organization_id, warehouseId, {
      userId,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== KPI TRACKING ====================

  @Post('warehouses/:warehouseId/kpis/record')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'system')
  @ApiOperation({ summary: 'Record daily KPIs' })
  @HttpCode(HttpStatus.OK)
  async recordDailyKPIs(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body('date') date?: string,
  ) {
    return this.service.recordDailyKPIs(user.organization_id, warehouseId, date ? new Date(date) : new Date());
  }

  @Get('warehouses/:warehouseId/kpis')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'executive_viewer')
  @ApiOperation({ summary: 'Get KPIs' })
  async getKPIs(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getKPIs(user.organization_id, warehouseId, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== ADVANCED WAREHOUSE FUNCTIONS ====================

  @Get('warehouses/:warehouseId/analytics')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'executive_viewer')
  @ApiOperation({ summary: 'Get warehouse analytics and performance dashboard' })
  async getWarehouseAnalytics(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.getWarehouseAnalytics(user.organization_id, warehouseId, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  @Get('warehouses/:warehouseId/inventory/summary')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'inventory_controller')
  @ApiOperation({ summary: 'Get inventory summary with value analytics' })
  async getInventorySummary(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.service.getInventorySummary(user.organization_id, warehouseId);
  }

  @Get('warehouses/:warehouseId/movements/summary')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get movement summary and trending' })
  async getMovementSummary(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.service.getMovementSummary(user.organization_id, warehouseId);
  }

  @Post('inventory/cycle-count')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'inventory_controller')
  @ApiOperation({ summary: 'Perform cycle count on inventory' })
  async cycleCount(
    @CurrentUser() user: User,
    @Body() data: any,
  ) {
    return this.service.cycleCount(user.organization_id, user.id, data);
  }

  @Post('inventory/pick-optimize')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'picker')
  @ApiOperation({ summary: 'Get optimized picking path for fulfillment' })
  async optimizePicking(
    @CurrentUser() user: User,
    @Body() data: any,
  ) {
    return this.service.optimizePicking(user.organization_id, data.warehouseId, data.options || data);
  }

  @Get('warehouses/:warehouseId/replenishment-needs')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Get zone replenishment needs' })
  async getZoneReplenishmentNeeds(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('minStockThreshold') minStockThreshold?: string,
    @Query('sortBy') sortBy?: string,
  ) {
    return this.service.getZoneReplenishmentNeeds(user.organization_id, warehouseId, {
      minStockThreshold: minStockThreshold ? Number(minStockThreshold) : undefined,
      sortBy: sortBy as any,
    });
  }

  @Post('waves/auto-schedule')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Auto-schedule wave based on business rules' })
  async autoScheduleWave(
    @CurrentUser() user: User,
    @Body() data: any,
  ) {
    // Need warehouseId from body
    const warehouseId = data.warehouseId;
    if (!warehouseId) {
      throw new BadRequestException('warehouseId is required');
    }
    return this.service.autoScheduleWave(user.organization_id, warehouseId, {
      priority: data.priority?.split(',') || ['order_count'],
      timeWindow: data.timeWindow,
    });
  }

  @Get('warehouses/:warehouseId/digital-twin')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Export current warehouse state for digital twin' })
  async exportDigitalTwinState(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.service.exportDigitalTwinState(user.organization_id, warehouseId);
  }

  @Post('inventory/safety-stock')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Calculate safety stock for an item' })
  async calculateSafetyStock(
    @CurrentUser() user: User,
    @Body() data: {
      productId: string;
      leadTimeDays?: number;
      serviceLevel?: number;
      lookbackPeriods?: number;
    },
  ) {
    return this.service.calculateSafetyStock(user.organization_id, data.productId, {
      leadTimeDays: data.leadTimeDays,
      serviceLevel: data.serviceLevel,
      lookbackPeriods: data.lookbackPeriods,
    });
  }

  @Get('warehouses/:warehouseId/equipment/utilization')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get equipment utilization analytics' })
  async getEquipmentUtilization(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.service.getEquipmentUtilization(user.organization_id, warehouseId);
  }

  @Post('inventory/barcode-scan')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'receiving_clerk', 'picker')
  @ApiOperation({ summary: 'Process barcode scan for inventory location/adjustment' })
  async processBarcodeScan(
    @CurrentUser() user: User,
    @Body() data: any,
  ) {
    return this.service.processBarcodeScan(user.organization_id, user.id, data);
  }

  // ==================== PUTAWAY OPTIMIZATION ====================

  @Post('putaway/optimize')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Optimize putaway locations for inventory' })
  async optimizePutaway(
    @CurrentUser() user: User,
    @Body() data: {
      warehouseId: string;
      items: Array<{
        inventoryId: string;
        quantity: number;
        priority?: 'high' | 'medium' | 'low';
        requiresCold?: boolean;
        hazmatAllowed?: boolean;
      }>;
      algorithm?: 'nearest' | 'cluster' | 'zone' | 'hybrid';
    },
  ) {
    return this.service.optimizePutaway(user.organization_id, data.warehouseId, {
      items: data.items,
      algorithm: data.algorithm || 'hybrid',
    });
  }

  // ==================== INVENTORY VALUATION ====================

  @Get('warehouses/:warehouseId/inventory/valuation')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'finance_viewer')
  @ApiOperation({ summary: 'Calculate inventory valuation' })
  async getInventoryValuation(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('method') method?: 'FIFO' | 'LIFO' | 'WAC' | 'standard',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('includeAdjustments') includeAdjustments?: string,
    @Query('topN') topN?: string,
  ) {
    return this.service.getInventoryValuation(user.organization_id, warehouseId, method, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      includeAdjustments: includeAdjustments === 'true',
      topN: topN ? Number(topN) : undefined,
    });
  }

  // ==================== WAVE MANAGEMENT ENHANCEMENTS ====================

  @Post('waves/:id/execute')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Execute a released wave' })
  async executeWave(
    @CurrentUser() user: User,
    @Param('id') waveId: string,
  ) {
    return this.service.executeWave(user.organization_id, waveId, user.id);
  }

  @Post('waves/:id/complete')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Complete a wave' })
  async completeWave(
    @CurrentUser() user: User,
    @Param('id') waveId: string,
  ) {
    return this.service.completeWave(user.organization_id, waveId, user.id);
  }

  @Post('waves/cancel')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Cancel a wave by body payload' })
  async cancelWaveByBody(
    @CurrentUser() user: User,
    @Body() body: { id?: string; waveId?: string; reason?: string },
  ) {
    const waveId = body.id || body.waveId;
    if (!waveId) {
      throw new BadRequestException('Wave id is required');
    }
    return this.service.cancelWave(user.organization_id, waveId, user.id, body.reason);
  }

  @Post('waves/:id/cancel')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Cancel a wave' })
  async cancelWave(
    @CurrentUser() user: User,
    @Param('id') waveId: string,
    @Body('reason') reason?: string,
  ) {
    return this.service.cancelWave(user.organization_id, waveId, user.id, reason);
  }

  // ==================== LABOR OPTIMIZATION ====================

  @Get('warehouses/:warehouseId/labor/productivity')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'supervisor')
  @ApiOperation({ summary: 'Analyze labor productivity' })
  async analyzeLaborProductivity(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.analyzeLaborProductivity(user.organization_id, warehouseId, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== EQUIPMENT MAINTENANCE ====================

  @Post('warehouses/:warehouseId/equipment/:equipmentId/maintenance')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Schedule equipment maintenance' })
  async scheduleEquipmentMaintenance(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Param('equipmentId') equipmentId: string,
    @Body('maintenanceType') maintenanceType: 'preventive' | 'corrective' | 'predictive',
  ) {
    return this.service.scheduleEquipmentMaintenance(user.organization_id, warehouseId, equipmentId, maintenanceType);
  }

  @Get('warehouses/:warehouseId/equipment/maintenance-alerts')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Get equipment maintenance alerts' })
  async getEquipmentMaintenanceAlerts(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
  ) {
    return this.service.getEquipmentMaintenanceAlerts(user.organization_id, warehouseId);
  }

  // ==================== DIGITAL TWIN ADVANCED ====================

  @Post('warehouses/:warehouseId/digital-twin/simulate')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Simulate warehouse changes' })
  async simulateWarehouseChanges(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body() data: {
      changes: Array<{
        type: 'add_location' | 'remove_location' | 'move_inventory' | 'change_capacity';
        data: any;
      }>;
    },
  ) {
    return this.service.simulateWarehouseChanges(user.organization_id, warehouseId, data.changes);
  }

  // ==================== TRANSFER ORDERS ====================

  @Get('warehouses/:warehouseId/transfers')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List transfer orders for warehouse' })
  async listTransferOrders(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('status') status?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.listTransferOrders(user.organization_id, warehouseId, {
      status,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  @Post('inventory/transfer-orders')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Create a transfer order' })
  async createTransferOrder(
    @CurrentUser() user: User,
    @Body() data: {
      fromWarehouseId: string;
      toWarehouseId: string;
      items: Array<{ productId: string; quantity: number; uom?: string; reason?: string }>;
      notes?: string;
    },
  ) {
    return this.service.createTransferOrder(user.organization_id, user.id, data);
  }

  @Post('inventory/transfer-orders/:transferId/receive')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'receiving_clerk')
  @ApiOperation({ summary: 'Receive a transfer order' })
  async receiveTransferOrder(
    @CurrentUser() user: User,
    @Param('transferId') transferId: string,
    @Body() data?: any,
  ) {
    return this.service.receiveTransferOrder(user.organization_id, user.id, transferId, data);
  }

  @Post('inventory/transfer-orders/:transferId/cancel')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Cancel a transfer order' })
  async cancelTransferOrder(
    @CurrentUser() user: User,
    @Param('transferId') transferId: string,
    @Body('reason') reason?: string,
  ) {
    return this.service.cancelTransferOrder(user.organization_id, user.id, transferId, reason);
  }

  // ==================== LOTS & EXPIRY TRACKING ====================

  @Get('warehouses/:warehouseId/lots/expiring')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List expiring lots' })
  async getExpiringLots(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('daysThreshold') daysThreshold?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getExpiringLots(
      user.organization_id,
      warehouseId,
      daysThreshold ? Number(daysThreshold) : 30,
      limit ? Number(limit) : 50,
    );
  }

  @Get('warehouses/:warehouseId/lots')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'List lots in warehouse' })
  async listLots(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('productId') productId?: string,
    @Query('lotNumber') lotNumber?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.service.listLots(user.organization_id, warehouseId, {
      productId,
      lotNumber,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
  }

  // ==================== STOCK ALERTS ====================

  @Get('warehouses/:warehouseId/alerts')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get stock alerts for warehouse' })
  async getStockAlerts(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('alertType') alertType?: string,
    @Query('priority') priority?: string,
    @Query('productId') productId?: string,
    @Query('unresolvedOnly') unresolvedOnly?: string,
  ) {
    return this.service.getStockAlerts(user.organization_id, warehouseId, {
      alertType,
      priority,
      productId,
      unresolvedOnly: unresolvedOnly === 'true',
    });
  }

  @Post('alerts/:alertId/resolve')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Resolve a stock alert' })
  async resolveStockAlert(
    @CurrentUser() user: User,
    @Param('alertId') alertId: string,
    @Body('resolutionNotes') resolutionNotes?: string,
  ) {
    return this.service.resolveStockAlert(user.organization_id, user.id, alertId, resolutionNotes || 'Resolved');
  }

  @Post('alerts/:alertId/dismiss')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Dismiss a stock alert' })
  async dismissStockAlert(
    @CurrentUser() user: User,
    @Param('alertId') alertId: string,
    @Body('reason') reason?: string,
  ) {
    return this.service.dismissStockAlert(user.organization_id, user.id, alertId, reason);
  }

  // ==================== BULK INVENTORY OPERATIONS ====================

  @Post('inventory/bulk-update')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Bulk update inventory on-hand quantities' })
  async bulkUpdateOnHand(
    @CurrentUser() user: User,
    @Body() data: {
      updates: Array<{ inventoryId: string; quantity: number; reason: string; referenceId?: string }>;
    },
  ) {
    return this.service.bulkUpdateOnHand(user.organization_id, user.id, data.updates || []);
  }

  @Post('inventory/bulk-adjust')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Bulk inventory adjustments' })
  async bulkInventoryAdjustment(
    @CurrentUser() user: User,
    @Body() data: {
      warehouseId: string;
      adjustments: Array<{
        productId: string;
        adjustmentType: 'increase' | 'decrease';
        quantity: number;
        reason: string;
        locationId?: string;
      }>;
    },
  ) {
    return this.service.bulkInventoryAdjustment(user.organization_id, user.id, data);
  }

  // ==================== ABC, AGING & TURNOVER ANALYTICS ====================

  @Get('warehouses/:warehouseId/analytics/abc-analysis')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get ABC analysis report' })
  async getABCAnalysis(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('period') period?: string,
    @Query('methodology') methodology?: string,
  ) {
    return this.service.getABCAnalysis(user.organization_id, warehouseId, { period, methodology });
  }

  @Post('warehouses/:warehouseId/abc-analysis')
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager')
  @ApiOperation({ summary: 'Run ABC analysis report' })
  async performABCAnalysis(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Body() body?: { fromDate?: string; toDate?: string },
  ) {
    return this.service.getABCAnalysis(user.organization_id, warehouseId, {
      fromDate: body?.fromDate ? new Date(body.fromDate) : undefined,
      toDate: body?.toDate ? new Date(body.toDate) : undefined,
    });
  }

  @Get(['warehouses/:warehouseId/analytics/stock-aging', 'warehouses/:warehouseId/stock-aging'])
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get stock aging report' })
  async getStockAgingReport(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('daysThreshold') daysThreshold?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.getStockAgingReport(user.organization_id, warehouseId, {
      daysThreshold: daysThreshold ? Number(daysThreshold) : undefined,
      status,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(['warehouses/:warehouseId/analytics/turnover', 'warehouses/:warehouseId/inventory-turnover'])
  @Roles('owner', 'admin', 'operations_manager', 'warehouse_manager', 'logistics_viewer')
  @ApiOperation({ summary: 'Get inventory turnover report' })
  async getInventoryTurnover(
    @CurrentUser() user: User,
    @Param('warehouseId') warehouseId: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('category') category?: string,
  ) {
    return this.service.getInventoryTurnover(user.organization_id, warehouseId, {
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
      category,
    });
  }
}
