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
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { WarehouseAdvancedService } from './warehouse-advanced.service';
import {
  SlottingEntity,
  SlottingStrategy,
  SlottingStatus,
} from './entities/slotting.entity';
import {
  LaborManagementEntity,
  EmployeeType,
  ShiftType,
  TaskType,
  TaskStatus,
} from './entities/labor-management.entity';
import {
  WaveEntity,
  WaveTaskEntity,
} from './entities/wave.entity';
import {
  InventoryOptimizationType,
} from './services/inventory-optimization.service';

@ApiTags('Warehouse Advanced')
@Controller('api/v1/private/warehouse-advanced')
export class WarehouseAdvancedController {
  constructor(private readonly service: WarehouseAdvancedService) {}

  // ============================================================
  // Slotting
  // ============================================================

  @Post('warehouses/:warehouseId/slotting')
  @ApiOperation({ summary: 'Create slotting optimization plan' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async createSlottingPlan(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      zone_id?: string;
      strategy: SlottingStrategy;
      analysis_period_days?: number;
      constraints?: any;
      sku_filters?: any;
      created_by: string;
    },
  ) {
    if (!body.strategy) throw new BadRequestException('strategy is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createSlottingPlan({ warehouseId, ...body }, body.created_by);
  }

  @Get('warehouses/:warehouseId/slotting')
  @ApiOperation({ summary: 'List slotting plans' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiQuery({ name: 'zone_id', required: false })
  @ApiQuery({ name: 'status', required: false, enum: SlottingStatus })
  @ApiQuery({ name: 'strategy', required: false, enum: SlottingStrategy })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listSlottingPlans(
    @Param('warehouseId') warehouseId: string,
    @Query('zone_id') zoneId?: string,
    @Query('status') status?: SlottingStatus,
    @Query('strategy') strategy?: SlottingStrategy,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.service.listSlottingPlans(warehouseId, { zoneId, status, strategy, page, limit });
  }

  @Get('warehouses/:warehouseId/slotting/:planId')
  @ApiOperation({ summary: 'Get slotting plan' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  async getSlottingPlan(
    @Param('warehouseId') warehouseId: string,
    @Param('planId') planId: string,
  ) {
    return this.service.getSlottingPlan(warehouseId, planId);
  }

  @Post('warehouses/:warehouseId/slotting/:planId/approve')
  @ApiOperation({ summary: 'Approve slotting plan' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiQuery({ name: 'approved_by', required: true })
  async approveSlottingPlan(
    @Param('warehouseId') warehouseId: string,
    @Param('planId') planId: string,
    @Query('approved_by') approvedBy: string,
  ) {
    if (!approvedBy) throw new BadRequestException('approved_by is required');
    return this.service.approveSlottingPlan(warehouseId, planId, approvedBy);
  }

  @Post('warehouses/:warehouseId/slotting/:planId/execute')
  @ApiOperation({ summary: 'Execute slotting plan' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiQuery({ name: 'executed_by', required: true })
  async executeSlottingPlan(
    @Param('warehouseId') warehouseId: string,
    @Param('planId') planId: string,
    @Query('executed_by') executedBy: string,
  ) {
    if (!executedBy) throw new BadRequestException('executed_by is required');
    return this.service.executeSlottingPlan(warehouseId, planId, executedBy);
  }

  @Post('warehouses/:warehouseId/slotting/:planId/rollback')
  @ApiOperation({ summary: 'Rollback slotting plan' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'planId', description: 'Plan ID' })
  @ApiQuery({ name: 'rolled_back_by', required: true })
  async rollbackSlottingPlan(
    @Param('warehouseId') warehouseId: string,
    @Param('planId') planId: string,
    @Query('rolled_back_by') rolledBackBy: string,
  ) {
    if (!rolledBackBy) throw new BadRequestException('rolled_back_by is required');
    return this.service.rollbackSlottingPlan(warehouseId, planId, rolledBackBy);
  }

  // ============================================================
  // Labor Management
  // ============================================================

  @Post('warehouses/:warehouseId/shifts')
  @ApiOperation({ summary: 'Create shift schedule' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async createShiftSchedule(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      zone_id?: string;
      schedule: {
        shiftId: string;
        name: string;
        type: ShiftType;
        startTime: string;
        endTime: string;
        daysOfWeek: number[];
        timezone: string;
        breakSchedule: Array<{ startTime: string; durationMinutes: number; paid: boolean }>;
        assignedZones: string[];
        requiredSkills: string[];
        minEmployees: number;
        maxEmployees: number;
      };
      effective_from: string;
      effective_to?: string;
      created_by: string;
    },
  ) {
    if (!body.schedule) throw new BadRequestException('schedule is required');
    if (!body.effective_from) throw new BadRequestException('effective_from is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createShiftSchedule({
      warehouseId,
      ...body,
      effectiveFrom: new Date(body.effective_from),
      effectiveTo: body.effective_to ? new Date(body.effective_to) : undefined,
    });
  }

  @Get('warehouses/:warehouseId/shifts')
  @ApiOperation({ summary: 'Get shift schedule for date' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiQuery({ name: 'date', required: true })
  @ApiQuery({ name: 'zone_id', required: false })
  async getShiftSchedule(
    @Param('warehouseId') warehouseId: string,
    @Query('date') date: string,
    @Query('zone_id') zoneId?: string,
  ) {
    if (!date) throw new BadRequestException('date is required');
    return this.service.getShiftSchedule(warehouseId, new Date(date), zoneId);
  }

  @Post('warehouses/:warehouseId/shifts/:shiftId/assign')
  @ApiOperation({ summary: 'Assign employee to shift' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'shiftId', description: 'Shift ID' })
  async assignEmployeeToShift(
    @Param('warehouseId') warehouseId: string,
    @Param('shiftId') shiftId: string,
    @Body() body: {
      date: string;
      employee_id: string;
      employee_profile: {
        employeeId: string;
        firstName: string;
        lastName: string;
        email: string;
        phone?: string;
        hireDate: string;
        employeeType: EmployeeType;
        certifications: string[];
        skills: string[];
        preferredZones: string[];
        maxWeightCapacity?: number;
        equipmentCertifications: string[];
      };
    },
  ) {
    if (!body.date) throw new BadRequestException('date is required');
    if (!body.employee_id) throw new BadRequestException('employee_id is required');
    if (!body.employee_profile) throw new BadRequestException('employee_profile is required');
    return this.service.assignEmployeeToShift(warehouseId, new Date(body.date), shiftId, body.employee_id, body.employee_profile);
  }

  @Post('warehouses/:warehouseId/tasks')
  @ApiOperation({ summary: 'Assign task to employee' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async assignTask(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      employee_id: string;
      taskType: TaskType;
      zone_id?: string;
      location_id?: string;
      priority: number;
      estimatedDurationMinutes: number;
      dependencies?: string[];
      assigned_by: string;
    },
  ) {
    if (!body.employee_id) throw new BadRequestException('employee_id is required');
    if (!body.taskType) throw new BadRequestException('taskType is required');
    if (!body.assigned_by) throw new BadRequestException('assigned_by is required');
    return this.service.assignTask({ warehouseId, ...body });
  }

  @Put('warehouses/:warehouseId/tasks/:taskId/status')
  @ApiOperation({ summary: 'Update task status' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'taskId', description: 'Task ID' })
  async updateTaskStatus(
    @Param('warehouseId') warehouseId: string,
    @Param('taskId') taskId: string,
    @Body() body: {
      employee_id: string;
      status: TaskStatus;
      actualDurationMinutes?: number;
    },
  ) {
    if (!body.employee_id) throw new BadRequestException('employee_id is required');
    if (!body.status) throw new BadRequestException('status is required');
    return this.service.updateTaskStatus(warehouseId, body.employee_id, taskId, body.status, body.actualDurationMinutes);
  }

  @Get('warehouses/:warehouseId/employees/:employeeId/tasks')
  @ApiOperation({ summary: 'Get employee tasks' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'employeeId', description: 'Employee ID' })
  @ApiQuery({ name: 'date', required: false })
  async getEmployeeTasks(
    @Param('warehouseId') warehouseId: string,
    @Param('employeeId') employeeId: string,
    @Query('date') date?: string,
  ) {
    return this.service.getEmployeeTasks(warehouseId, employeeId, date ? new Date(date) : undefined);
  }

  @Post('warehouses/:warehouseId/attendance/clock-in')
  @ApiOperation({ summary: 'Clock in employee' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async clockIn(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      employee_id: string;
      shift_id: string;
      zone_id?: string;
    },
  ) {
    if (!body.employee_id) throw new BadRequestException('employee_id is required');
    if (!body.shift_id) throw new BadRequestException('shift_id is required');
    return this.service.clockIn({ warehouseId, ...body });
  }

  @Post('warehouses/:warehouseId/attendance/clock-out')
  @ApiOperation({ summary: 'Clock out employee' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async clockOut(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      employee_id: string;
      break_minutes?: number;
    },
  ) {
    if (!body.employee_id) throw new BadRequestException('employee_id is required');
    return this.service.clockOut(warehouseId, body.employee_id, body.break_minutes);
  }

  @Get('warehouses/:warehouseId/employees/:employeeId/performance')
  @ApiOperation({ summary: 'Get employee performance' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'employeeId', description: 'Employee ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  async getEmployeePerformance(
    @Param('warehouseId') warehouseId: string,
    @Param('employeeId') employeeId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.getEmployeePerformance(warehouseId, employeeId, new Date(from), new Date(to));
  }

  @Get('warehouses/:warehouseId/performance')
  @ApiOperation({ summary: 'Get warehouse performance summary' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'zone_id', required: false })
  async getWarehousePerformance(
    @Param('warehouseId') warehouseId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('zone_id') zoneId?: string,
  ) {
    if (!from || !to) throw new BadRequestException('from and to are required');
    return this.service.getWarehousePerformance(warehouseId, new Date(from), new Date(to), zoneId);
  }

  @Get('warehouses/:warehouseId/labor-standards')
  @ApiOperation({ summary: 'Get labor standards' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async getLaborStandards(@Param('warehouseId') warehouseId: string) {
    return this.service.getLaborStandards(warehouseId);
  }

  // ============================================================
  // Wave Optimization
  // ============================================================

  @Post('warehouses/:warehouseId/waves/optimize')
  @ApiOperation({ summary: 'Optimize wave planning' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async optimizeWaves(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      orders: Array<{
        orderId: string;
        priority: number;
        cutoffTime: string;
        lines: Array<{
          skuId: string;
          quantity: number;
          locationId?: string;
          zoneId?: string;
        }>;
      }>;
      objectives: Array<'minimize_waves' | 'minimize_travel' | 'balance_workload' | 'minimize_latency' | 'maximize_throughput' | 'minimize_cutoff_risk'>;
      constraints: {
        maxWaves?: number;
        maxLinesPerWave?: number;
        maxItemsPerWave?: number;
        maxWeightPerWave?: number;
        maxVolumePerWave?: number;
        maxTravelDistancePerWave?: number;
        maxDurationMinutes?: number;
        zoneCompatibility?: Record<string, string[]>;
        skuSegregation?: string[][];
        cutoffBufferMinutes?: number;
      };
      resources: {
        pickersAvailable: number;
        packersAvailable: number;
        equipmentAvailable: Record<string, number>;
      };
    },
  ) {
    if (!body.orders?.length) throw new BadRequestException('orders is required');
    if (!body.objectives?.length) throw new BadRequestException('objectives is required');
    if (!body.resources?.pickersAvailable) throw new BadRequestException('resources.pickersAvailable is required');

    return this.service.optimizeWaves({
      warehouseId,
      orders: body.orders.map(o => ({ ...o, cutoffTime: new Date(o.cutoffTime) })),
      objectives: body.objectives,
      constraints: body.constraints,
      resources: body.resources,
    });
  }

  @Post('warehouses/:warehouseId/waves/from-optimization')
  @ApiOperation({ summary: 'Create waves from optimization result' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async createWavesFromOptimization(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      optimizationResult: any;
      created_by: string;
    },
  ) {
    if (!body.optimizationResult) throw new BadRequestException('optimizationResult is required');
    if (!body.created_by) throw new BadRequestException('created_by is required');
    return this.service.createWavesFromOptimization(warehouseId, body.optimizationResult, body.created_by);
  }

  @Post('warehouses/:warehouseId/waves/:waveId/release')
  @ApiOperation({ summary: 'Release wave for execution' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'waveId', description: 'Wave ID' })
  @ApiQuery({ name: 'released_by', required: true })
  async releaseWave(
    @Param('warehouseId') warehouseId: string,
    @Param('waveId') waveId: string,
    @Query('released_by') releasedBy: string,
  ) {
    if (!releasedBy) throw new BadRequestException('released_by is required');
    return this.service.releaseWave(warehouseId, waveId, releasedBy);
  }

  @Get('warehouses/:warehouseId/waves/:waveId/progress')
  @ApiOperation({ summary: 'Get wave execution progress' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'waveId', description: 'Wave ID' })
  async getWaveProgress(
    @Param('warehouseId') warehouseId: string,
    @Param('waveId') waveId: string,
  ) {
    return this.service.getWaveProgress(warehouseId, waveId);
  }

  @Post('warehouses/:warehouseId/waves/:waveId/reoptimize')
  @ApiOperation({ summary: 'Reoptimize wave' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiParam({ name: 'waveId', description: 'Wave ID' })
  async reoptimizeWave(
    @Param('warehouseId') warehouseId: string,
    @Param('waveId') waveId: string,
    @Body() body: { reason: string },
  ) {
    if (!body.reason) throw new BadRequestException('reason is required');
    return this.service.reoptimizeWave(warehouseId, waveId, body.reason);
  }

  // ============================================================
  // Inventory Optimization
  // ============================================================

  @Post('warehouses/:warehouseId/inventory/optimize')
  @ApiOperation({ summary: 'Run inventory optimization' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async runOptimization(
    @Param('warehouseId') warehouseId: string,
    @Body() body: {
      types?: InventoryOptimizationType[];
      analysis_period_days?: number;
    } = {},
  ) {
    return this.service.runOptimization(
      warehouseId,
      body.types || Object.values(InventoryOptimizationType),
      body.analysis_period_days || 90,
    );
  }

  @Get('warehouses/:warehouseId/inventory/replenishment-rules')
  @ApiOperation({ summary: 'Get replenishment rules' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async getReplenishmentRules(@Param('warehouseId') warehouseId: string) {
    return this.service.getReplenishmentRules(warehouseId);
  }

  @Get('warehouses/:warehouseId/inventory/replenishment-tasks')
  @ApiOperation({ summary: 'Get replenishment tasks' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async getReplenishmentTasks(@Param('warehouseId') warehouseId: string) {
    return this.service.generateReplenishmentTasks(warehouseId);
  }

  @Get('warehouses/:warehouseId/inventory/rebalancing-plan')
  @ApiOperation({ summary: 'Get rebalancing plan' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  async getRebalancingPlan(@Param('warehouseId') warehouseId: string) {
    return this.service.generateRebalancingPlan(warehouseId);
  }

  @Get('warehouses/:warehouseId/inventory/dead-stock')
  @ApiOperation({ summary: 'Identify dead stock' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiQuery({ name: 'no_movement_days', required: false, type: Number })
  async getDeadStock(
    @Param('warehouseId') warehouseId: string,
    @Query('no_movement_days') noMovementDays?: number,
  ) {
    return this.service.identifyDeadStock(warehouseId, noMovementDays || 180);
  }

  @Get('warehouses/:warehouseId/inventory/expiring-stock')
  @ApiOperation({ summary: 'Identify expiring stock' })
  @ApiParam({ name: 'warehouseId', description: 'Warehouse ID' })
  @ApiQuery({ name: 'warning_days', required: false, type: Number })
  async getExpiringStock(
    @Param('warehouseId') warehouseId: string,
    @Query('warning_days') warningDays?: number,
  ) {
    return this.service.identifyExpiringStock(warehouseId, warningDays || 30);
  }

  // ============================================================
  // Health Check
  // ============================================================

  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  async healthCheck() {
    return this.service.healthCheck();
  }
}