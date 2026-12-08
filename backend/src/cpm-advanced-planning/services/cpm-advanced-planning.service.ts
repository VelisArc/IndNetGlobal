import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  CPMMRPlan,
  CPMProductionSchedule,
  CPMCapacityPlan,
  CPMDemandPlan,
  CPMBoMLine,
  DemandPlanStatus,
  MRPPlanStatus,
  ScheduleStatus,
  CapacityStatus,
} from '../entities';
import { ProcurementService } from '../../procurement/procurement.service';
import { InventoryItem } from '../../inventory/entities';
import { DemandForecast } from '../../forecasting/entities/demand-forecast.entity';
import { User } from '../../iam/entities/user.entity';

@Injectable()
export class CPMAdvancedPlanningService {
  private readonly logger = new Logger(CPMAdvancedPlanningService.name);

  constructor(
    @InjectRepository(CPMMRPlan)
    private readonly mrpPlanRepo: Repository<CPMMRPlan>,
    @InjectRepository(CPMProductionSchedule)
    private readonly scheduleRepo: Repository<CPMProductionSchedule>,
    @InjectRepository(CPMCapacityPlan)
    private readonly capacityRepo: Repository<CPMCapacityPlan>,
    @InjectRepository(CPMDemandPlan)
    private readonly demandRepo: Repository<CPMDemandPlan>,
    @InjectRepository(CPMBoMLine)
    private readonly bomLineRepo: Repository<CPMBoMLine>,
    @InjectRepository(InventoryItem)
    private readonly itemRepo: Repository<InventoryItem>,
    @InjectRepository(DemandForecast)
    private readonly forecastRepo: Repository<DemandForecast>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly procurementService: ProcurementService,
  ) {}

  // ============================================================
  // MRP Planning Engine
  // ============================================================

  async generateMRPPlan(
    organizationId: string,
    planType: 'material_requirements' | 'capacity_requirements' | 'sales_forecast',
    options: {
      horizonMonths?: number;
      constraints?: Record<string, any>;
      actorId?: string;
    } = {},
  ): Promise<CPMMRPlan> {
    const plan = this.mrpPlanRepo.create({
      organization_id: organizationId,
      plan_type: planType,
      status: 'pending' as MRPPlanStatus,
      constraints: options.constraints || null,
      created_by: options.actorId || 'system',
      total_material_cost: 0,
      total_capacity_hours: 0,
      total_labor_hours: 0,
    });

    return this.mrpPlanRepo.save(plan);
  }

  async runMRPSweep(
    organizationId: string,
    planId: string,
  ): Promise<{ schedules: CPMProductionSchedule[]; capacities: CPMCapacityPlan[] }> {
    const plan = await this.mrpPlanRepo.findOne({
      where: { id: planId, organization_id: organizationId },
    });
    if (!plan) {
      throw new NotFoundException('MRP plan not found');
    }

    if (plan.status !== 'pending') {
      throw new BadRequestException('MRP plan must be in pending status to run');
    }

    try {
      await this.mrpPlanRepo.update(planId, {
        status: 'in_progress' as MRPPlanStatus,
        started_at: new Date(),
      });

      const { schedules, capacities } = await this.computePlan(organizationId, plan);

      await this.mrpPlanRepo.update(planId, {
        status: 'completed' as MRPPlanStatus,
        completed_at: new Date(),
        results: {
          schedules_count: schedules.length,
          capacities_count: capacities.length,
        },
      });

      return { schedules, capacities };
    } catch (error) {
      await this.mrpPlanRepo.update(planId, {
        status: 'failed' as MRPPlanStatus,
        error_details: {
          message: (error as Error)?.message || 'Unknown error',
          stack: (error as Error)?.stack,
        },
      });
      throw error;
    }
  }

  private async computePlan(
    organizationId: string,
    plan: CPMMRPlan,
  ): Promise<{ schedules: CPMProductionSchedule[]; capacities: CPMCapacityPlan[] }> {
    const schedules: CPMProductionSchedule[] = [];
    const capacities: CPMCapacityPlan[] = [];

    // Get demand plans for horizon
    const horizonEnds = new Date();
    const horizonMonths = plan.plan_type === 'sales_forecast' ? 6 : 12;
    horizonEnds.setMonth(horizonEnds.getMonth() + horizonMonths);

    const demandPlans = await this.demandRepo.find({
      where: {
        organization_id: organizationId,
        promised_date: In([]), // Will filter below
      },
    });

    const filteredDemand = demandPlans.filter(d =>
      new Date(d.promised_date) <= horizonEnds && d.status !== 'expired'
    );

    // Get inventory items
    const items = await this.itemRepo.find({
      where: { warehouse: { organization_id: organizationId }, is_active: true },
    });

    // Generate schedules for each demand item
    for (const demand of filteredDemand) {
      const item = items.find(i => i.id === demand.item_id);
      if (!item) continue;

      const schedule = this.scheduleRepo.create({
        organization_id: organizationId,
        item_id: demand.item_id,
        sku: demand.sku,
        item_name: demand.item_name,
        status: 'scheduled' as ScheduleStatus,
        scheduled_start: this.deriveStartDate(demand.promised_date),
        scheduled_end: this.deriveEndDate(demand.promised_date),
        planned_quantity: demand.quantity,
        yield_target: 98.5,
        setup_time: 30,
        run_time: this.calculateRunTime(demand.quantity, item),
        teardown_time: 15,
        total_time: 0,
        machine_id: item.warehouse_id || 'default-machine',
        workcenter_id: 'default-workcenter',
        priority: this.calculatePriority(demand),
        operation_sequence: '1',
        routing_id: 'default-routing',
        parent_job_id: demand.id,
        created_by: demand.created_by,
      });

      schedule.total_time = schedule.setup_time + schedule.run_time + schedule.teardown_time;
      schedules.push(schedule);
    }

    // Compute capacity utilization
    const machineIds = [...new Set(schedules.map(s => s.machine_id))];
    for (const machineId of machineIds) {
      const machineSchedules = schedules.filter(s => s.machine_id === machineId);
      const totalRunTime = machineSchedules.reduce((sum, s) => sum + (s.run_time || 0), 0);
      const totalSetupTime = machineSchedules.reduce((sum, s) => sum + (s.setup_time || 0), 0);
      const totalTeardownTime = machineSchedules.reduce((sum, s) => sum + (s.teardown_time || 0), 0);
      const totalTime = totalRunTime + totalSetupTime + totalTeardownTime;

      const capacity = this.capacityRepo.create({
        organization_id: organizationId,
        resource_id: machineId,
        resource_type: 'machine',
        resource_name: `Machine ${machineId}`,
        status: machineSchedules.length > 0 ? 'available' : 'available' as CapacityStatus,
        period_start: new Date(),
        period_end: horizonEnds,
        capacity_hours: 160, // Standard 8-hour workday * 20 days
        used_hours: totalTime / 60,
        available_hours: 160 - (totalTime / 60),
        utilization_rate: totalTime > 0 ? (totalTime / 60) / 160 * 100 : 0,
        efficiency_percent: 95,
        total_cost: 0,
        created_by: 'system',
      });

      capacities.push(capacity);
    }

    return { schedules, capacities };
  }

  private deriveStartDate(promiseDate: Date): Date {
    // Schedule 3 days before promise date
    const start = new Date(promiseDate);
    start.setDate(start.getDate() - 3);
    return start;
  }

  private deriveEndDate(promiseDate: Date): Date {
    // Same day as promise
    return new Date(promiseDate);
  }

  private calculateRunTime(quantity: number, item: InventoryItem): number {
    // Simplified calculation based on item complexity
    const baseRate = 100; // units per hour
    return Math.max(15, Math.ceil(quantity / baseRate) * 60);
  }

  private calculatePriority(demand: CPMDemandPlan): 'low' | 'normal' | 'high' | 'critical' {
    const daysToFulfill = Math.ceil(
      (new Date(demand.promised_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    );
    
    if (demand.confidence < 50) return 'low';
    if (daysToFulfill < 3) return 'critical';
    if (daysToFulfill < 7) return 'high';
    return 'normal';
  }

  // ============================================================
  // Production Scheduling
  // ============================================================

  async createSchedule(
    organizationId: string,
    scheduleData: {
      item_id: string;
      planned_quantity: number;
      scheduled_start: Date;
      scheduled_end: Date;
      priority?: 'low' | 'normal' | 'high' | 'critical';
      constraints?: Record<string, any>;
    },
    actorId: string,
  ): Promise<CPMProductionSchedule> {
    const item = await this.itemRepo.findOne({
      where: { id: scheduleData.item_id, warehouse: { organization_id: organizationId } },
    });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }

    const schedule = this.scheduleRepo.create({
      organization_id: organizationId,
      item_id: scheduleData.item_id,
      sku: item.sku,
      item_name: item.name,
      status: 'scheduled' as ScheduleStatus,
      scheduled_start: scheduleData.scheduled_start,
      scheduled_end: scheduleData.scheduled_end,
      planned_quantity: scheduleData.planned_quantity,
      yield_target: 98.5,
      setup_time: 30,
      run_time: this.calculateRunTime(scheduleData.planned_quantity, item),
      teardown_time: 15,
      total_time: 0,
      machine_id: item.warehouse_id || 'default-machine',
      workcenter_id: 'default-workcenter',
      priority: scheduleData.priority || 'normal',
      constraints: scheduleData.constraints || null,
      created_by: actorId,
    });

    schedule.total_time = schedule.setup_time + schedule.run_time + schedule.teardown_time;

    return this.scheduleRepo.save(schedule);
  }

  async listSchedules(
    organizationId: string,
    filters: {
      status?: ScheduleStatus[];
      priority?: ('low' | 'normal' | 'high' | 'critical')[];
      item_id?: string;
      machine_id?: string;
      dateFrom?: Date;
      dateTo?: Date;
      limit?: number;
    } = {},
  ): Promise<CPMProductionSchedule[]> {
    const query = this.scheduleRepo
      .createQueryBuilder('schedule')
      .where('schedule.organization_id = :organizationId', { organizationId });

    if (filters.status?.length) {
      query.andWhere('schedule.status IN (:...statuses)', { statuses: filters.status });
    }
    if (filters.priority?.length) {
      query.andWhere('schedule.priority IN (:...priorities)', { priorities: filters.priority });
    }
    if (filters.item_id) {
      query.andWhere('schedule.item_id = :itemId', { itemId: filters.item_id });
    }
    if (filters.machine_id) {
      query.andWhere('schedule.machine_id = :machineId', { machineId: filters.machine_id });
    }
    if (filters.dateFrom) {
      query.andWhere('schedule.scheduled_start >= :dateFrom', { dateFrom: filters.dateFrom });
    }
    if (filters.dateTo) {
      query.andWhere('schedule.scheduled_end <= :dateTo', { dateTo: filters.dateTo });
    }

    return query
      .orderBy('schedule.scheduled_start', 'ASC')
      .take(filters.limit || 100)
      .getMany();
  }

  async updateScheduleStatus(
    organizationId: string,
    scheduleId: string,
    status: ScheduleStatus,
    updates?: {
      actual_start?: Date;
      actual_end?: Date;
      produced_quantity?: number;
      actual_cost?: number;
    },
  ): Promise<CPMProductionSchedule> {
    const schedule = await this.scheduleRepo.findOne({
      where: { id: scheduleId, organization_id: organizationId },
    });
    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }

    schedule.status = status;
    if (updates?.actual_start) schedule.actual_start = updates.actual_start;
    if (updates?.actual_end) schedule.actual_end = updates.actual_end;
    if (updates?.produced_quantity !== undefined) {
      schedule.produced_quantity = updates.produced_quantity;
      schedule.progress = updates.produced_quantity / schedule.planned_quantity * 100;
    }
    if (updates?.actual_cost !== undefined) {
      schedule.actual_cost = updates.actual_cost;
    }

    return this.scheduleRepo.save(schedule);
  }

  // ============================================================
  // Capacity Planning
  // ============================================================

  async listCapacityPlans(
    organizationId: string,
    filters: {
      resource_type?: 'machine' | 'labor' | 'floor_space' | 'energy' | 'raw_material';
      status?: CapacityStatus[];
      dateFrom?: Date;
      dateTo?: Date;
    } = {},
  ): Promise<CPMCapacityPlan[]> {
    const query = this.capacityRepo
      .createQueryBuilder('capacity')
      .where('capacity.organization_id = :organizationId', { organizationId });

    if (filters.resource_type) {
      query.andWhere('capacity.resource_type = :resourceType', { resourceType: filters.resource_type });
    }
    if (filters.status?.length) {
      query.andWhere('capacity.status IN (:...statuses)', { statuses: filters.status });
    }
    if (filters.dateFrom) {
      query.andWhere('capacity.period_start >= :dateFrom', { dateFrom: filters.dateFrom });
    }
    if (filters.dateTo) {
      query.andWhere('capacity.period_end <= :dateTo', { dateTo: filters.dateTo });
    }

    return query
      .orderBy('capacity.utilization_rate', 'DESC')
      .getMany();
  }

  async getBottlenecks(
    organizationId: string,
    utilizationThreshold = 85,
  ): Promise<CPMCapacityPlan[]> {
    return this.capacityRepo
      .createQueryBuilder('capacity')
      .where('capacity.organization_id = :organizationId', { organizationId })
      .andWhere('capacity.utilization_rate >= :threshold', { threshold: utilizationThreshold })
      .orderBy('capacity.utilization_rate', 'DESC')
      .getMany();
  }

  // ============================================================
  // Demand Planning
  // ============================================================

  async createDemandPlan(
    organizationId: string,
    demandData: {
      sku: string;
      promised_date: Date;
      quantity: number;
      source?: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
      source_reference_id?: string;
      confidence?: number;
      customer_id?: string;
    },
    actorId: string,
  ): Promise<CPMDemandPlan> {
    const item = await this.itemRepo.findOne({
      where: { sku: demandData.sku, warehouse: { organization_id: organizationId } },
    });
    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }

    const demand = this.demandRepo.create({
      organization_id: organizationId,
      item_id: item.id,
      sku: demandData.sku,
      item_name: item.name,
      status: 'planned' as DemandPlanStatus,
      source: demandData.source || 'manual',
      source_reference_id: demandData.source_reference_id || null,
      promised_date: demandData.promised_date,
      quantity: demandData.quantity,
      customer_id: demandData.customer_id || null,
      confidence: demandData.confidence || 100,
      fill_rate_target: 98,
      created_by: actorId,
    });

    return this.demandRepo.save(demand);
  }

  async listDemandPlans(
    organizationId: string,
    filters: {
      status?: 'planned' | 'buffered' | 'committed' | 'released' | 'expired';
      dateFrom?: Date;
      dateTo?: Date;
      sku?: string;
    } = {},
  ): Promise<CPMDemandPlan[]> {
    const query = this.demandRepo
      .createQueryBuilder('demand')
      .where('demand.organization_id = :organizationId', { organizationId });

    if (filters.status) {
      query.andWhere('demand.status = :status', { status: filters.status });
    }
    if (filters.sku) {
      query.andWhere('demand.sku = :sku', { sku: filters.sku });
    }
    if (filters.dateFrom) {
      query.andWhere('demand.promised_date >= :dateFrom', { dateFrom: filters.dateFrom });
    }
    if (filters.dateTo) {
      query.andWhere('demand.promised_date <= :dateTo', { dateTo: filters.dateTo });
    }

    return query
      .orderBy('demand.promised_date', 'ASC')
      .getMany();
  }

  // ============================================================
  // BOM Management
  // ============================================================

  async generateBOMFromForecasts(
    organizationId: string,
    parentItem: { item_id: string; sku: string; name: string; quantity: number },
    actorId: string,
  ): Promise<CPMBoMLine[]> {
    // Generate phantom BOM lines from demand forecasts
    const items = await this.itemRepo.find({
      where: { warehouse: { organization_id: organizationId }, is_active: true },
    });

    // Get raw material demand from forecasts
    const forecasts = await this.forecastRepo.find({
      where: { organization_id: organizationId, status: 'fresh' },
    });

    const bomLines: CPMBoMLine[] = [];
    const created = this.bomLineRepo.create.bind(this.bomLineRepo);

    for (const forecast of forecasts) {
      for (let i = 0; i < 5; i++) {
        const component = items.find(item => item.id === parentItem.item_id);
        if (!component) continue;

        const bomLine = created({
          organization_id: organizationId,
          parent_item_id: parentItem.item_id,
          parent_sku: parentItem.sku,
          parent_name: parentItem.name,
          component_item_id: items[i]?.id || items[0]?.id,
          component_sku: items[i]?.sku || 'COMPONENT-001',
          component_name: items[i]?.name || 'Component Item',
          quantity: Number(forecast.base_demand) / 4,
          uom_code: 'EA',
          lead_time: 7,
          created_by: actorId,
          sort_order: i + 1,
        });

        bomLines.push(bomLine);
      }
    }

    return Promise.all(bomLines.map(line => this.bomLineRepo.save(line)));
  }

  async validateSupplyChainCompleteness(
    organizationId: string,
    itemId: string,
  ): Promise<{
    complete: boolean;
    missingItems: Array<{
      component_id: string;
      required: number;
      available: number;
      gap: number;
    }>;
  }> {
    const bomLines = await this.bomLineRepo.find({
      where: { organization_id: organizationId, parent_item_id: itemId },
    });

    if (bomLines.length === 0) {
      return { complete: true, missingItems: [] };
    }

    const missingItems: Array<{
      component_id: string;
      required: number;
      available: number;
      gap: number;
    }> = [];

    for (const line of bomLines) {
      const component = await this.itemRepo.findOne({
        where: { id: line.component_item_id },
      });

      const required = line.quantity;
      const available = component?.quantity_on_hand || 0;
      const gap = required - available;

      if (gap > 0) {
        missingItems.push({
          component_id: line.component_item_id,
          required,
          available,
          gap,
        });
      }
    }

    return {
      complete: missingItems.length === 0,
      missingItems,
    };
  }

  // ============================================================
  // Analytics & Insights
  // ============================================================

  async getPlanningAnalytics(
    organizationId: string,
    options: { months?: number } = {},
  ): Promise<{
    schedules: { date: string; count: number }[];
    utilization: { machine_id: string; name: string; avg_utilization: number }[];
    bottlenecks: CPMCapacityPlan[];
    forecastAccuracy: { mape: number; count: number } | null;
  }> {
    const months = options.months || 3;
    const dateFrom = new Date();
    dateFrom.setMonth(dateFrom.getMonth() - months);

    // Schedule counts by week
    const schedules = await this.scheduleRepo
      .createQueryBuilder('schedule')
      .select('DATE_TRUNC(:week, schedule.scheduled_start)', 'date')
      .addSelect('COUNT(*)', 'count')
      .where('schedule.organization_id = :organizationId', { organizationId })
      .andWhere('schedule.scheduled_start >= :dateFrom', { dateFrom })
      .groupBy('DATE_TRUNC(:week, schedule.scheduled_start)')
      .orderBy('date')
      .setParameter('week', 'week')
      .getRawMany();

    // Capacity utilization by machine
    const utilization = await this.capacityRepo
      .createQueryBuilder('capacity')
      .select('capacity.machine_id')
      .addSelect('capacity.resource_name', 'name')
      .addSelect('AVG(capacity.utilization_rate)', 'avg_utilization')
      .where('capacity.organization_id = :organizationId', { organizationId })
      .groupBy('capacity.resource_id')
      .orderBy('avg_utilization', 'DESC')
      .getRawMany();

    // Bottleneck resources
    const bottlenecks = await this.getBottlenecks(organizationId, 75);

    // Forecast accuracy
    const forecasts = await this.forecastRepo.find({
      where: { organization_id: organizationId, status: 'fresh' },
    });

    const mapeValues = forecasts.map(f => f.backtest?.mape).filter(m => m !== null && m !== undefined) as number[];
    const forecastAccuracy = mapeValues.length > 0
      ? { mape: mapeValues.reduce((a, b) => a + b, 0) / mapeValues.length, count: mapeValues.length }
      : null;

    return {
      schedules: schedules.map(s => ({
        date: s.date.toISOString().slice(0, 10),
        count: parseInt(s.count, 10),
      })),
      utilization: utilization.map(u => ({
        machine_id: u.machine_id,
        name: u.name,
        avg_utilization: parseFloat(u.avg_utilization),
      })),
      bottlenecks,
      forecastAccuracy,
    };
  }

  async getSupplyChainRippleImpact(
    organizationId: string,
    sourceItemId: string,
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
    // Find all items that depend on this component
    const dependentLines = await this.bomLineRepo.find({
      where: {
        organization_id: organizationId,
        component_item_id: sourceItemId,
      },
    });

    const impactedItems: Array<{
      item_id: string;
      sku: string;
      name: string;
      dependency_depth: number;
      lead_time_impact: number;
    }> = [];
    let totalExposure = 0;

    for (const line of dependentLines) {
      const parentItem = await this.itemRepo.findOne({
        where: { id: line.parent_item_id },
      });

      if (parentItem) {
        totalExposure += line.quantity;
        impactedItems.push({
          item_id: parentItem.id,
          sku: parentItem.sku,
          name: parentItem.name,
          dependency_depth: 1,
          lead_time_impact: line.lead_time || 7,
        });
      }
    }

    return { impactedItems, totalExposure };
  }
}