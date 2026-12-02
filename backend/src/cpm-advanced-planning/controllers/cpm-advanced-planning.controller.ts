import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../auth/dto/login.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { OrgScopeGuard } from '../../guards/org-scope.guard';
import { CPMAdvancedPlanningService } from '../services/cpm-advanced-planning.service';
import { CPMMMRPlan } from '../entities/cpm-mrp-plan.entity';
import { CPMProductionSchedule } from '../entities/cpm-production-schedule.entity';
import { CPMCapacityPlan } from '../entities/cpm-capacity-plan.entity';
import { CPMDemandPlan } from '../entities/cpm-demand-plan.entity';

const READ_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PLANNER,
  Role.VIEWER,
  Role.SCM_OPERATIONS,
];

const WRITE_ROLES = [
  Role.OWNER,
  Role.WORKSPACE_OWNER,
  Role.SUPER_ADMIN,
  Role.ORG_ADMIN,
  Role.PROCUREMENT_MANAGER,
  Role.PLANNER,
  Role.SCM_OPERATIONS,
];

/**
 * CPM Advanced Planning Controller
 * 
 * Provides MRP planning, production scheduling, capacity planning, and demand planning
 * for Advanced Planning & Scheduling within the CPM ecosystem.
 * 
 * Features:
 * - Multi-tier MRP calculations with constraint propagation
 * - Constraint-based production scheduling with resource leveling
 * - Capacity requirement planning with bottleneck identification
 * - Demand-driven planning with confidence scoring
 * - Supply chain ripple impact analysis
 * - Comprehensive planning analytics
 */
@Controller('api/v1/private/cpm-advanced-planning')
@UseGuards(JwtAuthGuard, OrgScopeGuard, RolesGuard)
export class CPMAdvancedPlanningController {
  constructor(
    private readonly cpmPlanningService: CPMAdvancedPlanningService,
  ) {}

  // ============================================================
  // MRP Planning Endpoints
  // ============================================================

  /**
   * Create a new MRP plan
   * POST /api/v1/private/cpm-advanced-planning/mrp-plans
   */
  @Post('mrp-plans')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async createMRPPlan(
    @Req() req: any,
    @Body() body: {
      plan_type: 'material_requirements' | 'capacity_requirements' | 'sales_forecast';
      horizon_months?: number;
      constraints?: Record<string, any>;
    },
  ): Promise<CPMMMRPlan> {
    return this.cpmPlanningService.generateMRPPlan(
      req.user.organization_id,
      body.plan_type,
      {
        horizonMonths: body.horizon_months,
        constraints: body.constraints,
        actorId: req.user.id,
      },
    );
  }

  /**
   * Run MRP calculation for a specific plan
   * POST /api/v1/private/cpm-advanced-planning/mrp-plans/:id/run
   */
  @Post('mrp-plans/:id/run')
  @Roles(...WRITE_ROLES)
  async runMRPPlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ schedules: CPMProductionSchedule[]; capacities: CPMCapacityPlan[] }> {
    return this.cpmPlanningService.runMRPSweep(req.user.organization_id, id);
  }

  /**
   * List all MRP plans for organization
   * GET /api/v1/private/cpm-advanced-planning/mrp-plans
   */
  @Get('mrp-plans')
  @Roles(...READ_ROLES)
  async listMRPPlans(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
  ): Promise<CPMMMRPlan[]> {
    const repo = (this.cpmPlanningService as any).mrpPlanRepo;
    const query = repo
      .createQueryBuilder('plan')
      .where('plan.organization_id = :organizationId', { organizationId: req.user.organization_id });

    if (status) {
      query.andWhere('plan.status = :status', { status });
    }

    return query
      .orderBy('plan.created_at', 'DESC')
      .take(limit ? parseInt(limit, 10) : 50)
      .getMany();
  }

  /**
   * Get MRP plan details
   * GET /api/v1/private/cpm-advanced-planning/mrp-plans/:id
   */
  @Get('mrp-plans/:id')
  @Roles(...READ_ROLES)
  async getMRPPlan(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CPMMMRPlan> {
    const plan = await (this.cpmPlanningService as any).mrpPlanRepo.findOne({
      where: { id, organization_id: req.user.organization_id },
    });
    if (!plan) {
      throw new Error('MRP plan not found');
    }
    return plan;
  }

  // ============================================================
  // Production Scheduling Endpoints
  // ============================================================

  /**
   * Create a production schedule
   * POST /api/v1/private/cpm-advanced-planning/schedules
   */
  @Post('schedules')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async createSchedule(
    @Req() req: any,
    @Body() body: {
      item_id: string;
      planned_quantity: number;
      scheduled_start: Date;
      scheduled_end: Date;
      priority?: 'low' | 'normal' | 'high' | 'critical';
      constraints?: Record<string, any>;
    },
  ): Promise<CPMProductionSchedule> {
    // Parse dates from ISO strings
    const scheduleData = {
      ...body,
      scheduled_start: new Date(body.scheduled_start),
      scheduled_end: new Date(body.scheduled_end),
    };
    return this.cpmPlanningService.createSchedule(
      req.user.organization_id,
      scheduleData,
      req.user.id,
    );
  }

  /**
   * List production schedules
   * GET /api/v1/private/cpm-advanced-planning/schedules
   */
  @Get('schedules')
  @Roles(...READ_ROLES)
  async listSchedules(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('item_id') itemId?: string,
    @Query('machine_id') machineId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ): Promise<CPMProductionSchedule[]> {
    return this.cpmPlanningService.listSchedules(req.user.organization_id, {
      status: status as any,
      priority: priority as any,
      item_id: itemId,
      machine_id: machineId,
      dateFrom: from ? new Date(from) : undefined,
      dateTo: to ? new Date(to) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  /**
   * Update schedule status
   * PUT /api/v1/private/cpm-advanced-planning/schedules/:id/status
   */
  @Put('schedules/:id/status')
  @Roles(...WRITE_ROLES)
  async updateScheduleStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: {
      status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'delayed';
      actual_start?: Date;
      actual_end?: Date;
      produced_quantity?: number;
      actual_cost?: number;
    },
  ): Promise<CPMProductionSchedule> {
    return this.cpmPlanningService.updateScheduleStatus(
      req.user.organization_id,
      id,
      body.status as any,
      {
        actual_start: body.actual_start,
        actual_end: body.actual_end,
        produced_quantity: body.produced_quantity,
        actual_cost: body.actual_cost,
      },
    );
  }

  // ============================================================
  // Capacity Planning Endpoints
  // ============================================================

  /**
   * List capacity plans with bottleneck analysis
   * GET /api/v1/private/cpm-advanced-planning/capacities
   */
  @Get('capacities')
  @Roles(...READ_ROLES)
  async listCapacities(
    @Req() req: any,
    @Query('type') type?: string,
    @Query('bottleneck') bottleneck?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<CPMCapacityPlan[]> {
    if (bottleneck === 'true') {
      return this.cpmPlanningService.getBottlenecks(req.user.organization_id);
    }

    return this.cpmPlanningService.listCapacityPlans(req.user.organization_id, {
      resource_type: type as any,
      dateFrom: from ? new Date(from) : undefined,
      dateTo: to ? new Date(to) : undefined,
    });
  }

  /**
   * Get capacity utilization analytics
   * GET /api/v1/private/cpm-advanced-planning/capacities/utilization
   */
  @Get('capacities/utilization')
  @Roles(...READ_ROLES)
  async getCapacityUtilization(
    @Req() req: any,
    @Query('months') months?: string,
  ): Promise<{
    machine_id: string;
    name: string;
    avg_utilization: number;
    capacity: CPMCapacityPlan[];
  }[]> {
    const utilization = await this.cpmPlanningService.getPlanningAnalytics(
      req.user.organization_id,
      { months: months ? parseInt(months, 10) : undefined },
    ).then(r => r.utilization);

    return utilization.map(u => ({
      machine_id: u.machine_id,
      name: u.name,
      avg_utilization: u.avg_utilization,
      capacity: [],
    }));
  }

  // ============================================================
  // Demand Planning Endpoints
  // ============================================================

  /**
   * Create a demand plan
   * POST /api/v1/private/cpm-advanced-planning/demands
   */
  @Post('demands')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async createDemandPlan(
    @Req() req: any,
    @Body() body: {
      sku: string;
      promised_date: Date;
      quantity: number;
      source?: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
      source_reference_id?: string;
      confidence?: number;
      customer_id?: string;
    },
  ): Promise<CPMDemandPlan> {
    return this.cpmPlanningService.createDemandPlan(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  /**
   * List demand plans
   * GET /api/v1/private/cpm-advanced-planning/demands
   */
  @Get('demands')
  @Roles(...READ_ROLES)
  async listDemandPlans(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('sku') sku?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<CPMDemandPlan[]> {
    return this.cpmPlanningService.listDemandPlans(req.user.organization_id, {
      status: status as any,
      sku,
      dateFrom: from ? new Date(from) : undefined,
      dateTo: to ? new Date(to) : undefined,
    });
  }

  // ============================================================
  // BOM Management Endpoints
  // ============================================================

  /**
   * Generate BOM from forecasts
   * POST /api/v1/private/cpm-advanced-planning/bom/generate
   */
  @Post('bom/generate')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async generateBOMFromForecasts(
    @Req() req: any,
    @Body() body: {
      item_id: string;
      sku: string;
      name: string;
      quantity: number;
    },
  ): Promise<any[]> {
    return this.cpmPlanningService.generateBOMFromForecasts(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }

  // ============================================================
  // Supply Chain Analysis Endpoints
  // ============================================================

  /**
   * Get supply chain ripple impact analysis
   * GET /api/v1/private/cpm-advanced-planning/supply-chain-impact/:itemId
   */
  @Get('supply-chain-impact/:itemId')
  @Roles(...READ_ROLES)
  async getSupplyChainImpact(
    @Req() req: any,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<{
    impactedItems: Array<{
      item_id: string;
      sku: string;
      name: string;
      dependency_depth: number;
      lead_time_impact: number;
    }>;
    totalExposure: number;
  }> {
    return this.cpmPlanningService.getSupplyChainRippleImpact(
      req.user.organization_id,
      itemId,
    );
  }

  /**
   * Validate supply chain completeness for an item
   * GET /api/v1/private/cpm-advanced-planning/supply-chain-validation/:itemId
   */
  @Get('supply-chain-validation/:itemId')
  @Roles(...READ_ROLES)
  async validateSupplyChainCompleteness(
    @Req() req: any,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<{
    complete: boolean;
    missingItems: Array<{
      component_id: string;
      required: number;
      available: number;
      gap: number;
    }>;
  }> {
    return this.cpmPlanningService.validateSupplyChainCompleteness(
      req.user.organization_id,
      itemId,
    );
  }

  // ============================================================
  // Analytics Endpoints
  // ============================================================

  /**
   * Get comprehensive planning analytics
   * GET /api/v1/private/cpm-advanced-planning/analytics
   */
  @Get('analytics')
  @Roles(...READ_ROLES)
  async getPlanningAnalytics(
    @Req() req: any,
    @Query('months') months?: string,
  ): Promise<{
    schedules: { date: string; count: number }[];
    utilization: { machine_id: string; name: string; avg_utilization: number }[];
    bottlenecks: CPMCapacityPlan[];
    forecastAccuracy: { mape: number; count: number } | null;
  }> {
    return this.cpmPlanningService.getPlanningAnalytics(
      req.user.organization_id,
      { months: months ? parseInt(months, 10) : undefined },
    );
  }

  /**
   * Generate BOM from forecasts
   * POST /api/v1/private/cpm-advanced-planning/bom/generate
   */
  @Post('bom/generate')
  @Roles(...WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async generateBOMFromForecasts(
    @Req() req: any,
    @Body() body: {
      item_id: string;
      sku: string;
      name: string;
      quantity: number;
    },
  ): Promise<Array<{
    component_item_id: string;
    component_sku: string;
    component_name: string;
    quantity: number;
    lead_time: number;
  }>> {
    return this.cpmPlanningService.generateBOMFromForecasts(
      req.user.organization_id,
      body,
      req.user.id,
    );
  }
}