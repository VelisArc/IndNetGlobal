import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CONSENSUS_DECISIONS,
  ConsensusDecision,
  ConsensusDecisionType,
} from './entities/consensus-decision.entity';
import { DEMAND_SOURCES, DemandPlan, DemandSource } from './entities/demand-plan.entity';
import { GapAnalysis, GapSeverity } from './entities/gap-analysis.entity';
import {
  KpiSnapshot,
  SopKpiMetrics,
} from './entities/kpi-snapshot.entity';
import { SopScenario } from './entities/sop-scenario.entity';
import {
  SopCycle,
  SopCycleStatus,
  SOP_CYCLE_STATUSES,
} from './entities/sop-cycle.entity';
import { SupplyPlan } from './entities/supply-plan.entity';
import {
  aggregateKpis,
  capacityFeasibility,
  reconcilePlans,
  round2,
  simulateScenario,
  ScenarioBasePlan,
} from './sop-math.util';

/**
 * Explicit S&OP lifecycle. Terminal states (published, cancelled) have no
 * exits; an approved cycle can only be published or sent back to consensus.
 */
const SOP_TRANSITIONS: Record<SopCycleStatus, SopCycleStatus[]> = {
  draft: ['data_collection', 'cancelled'],
  data_collection: ['reconciled', 'cancelled'],
  reconciled: ['consensus', 'approved', 'data_collection', 'cancelled'],
  consensus: ['approved', 'reconciled', 'cancelled'],
  approved: ['published', 'consensus'],
  published: [],
  cancelled: [],
};

const LOCKED_STATUSES: SopCycleStatus[] = ['published', 'cancelled'];
const MAX_BULK_ROWS = 500;

interface SopActor {
  id?: string;
  organization_id?: string;
}

interface CycleFilters {
  status?: string;
  q?: string;
}

interface DemandInput {
  sku: string;
  category?: string;
  period?: string;
  forecast_quantity?: number;
  pipeline_quantity?: number;
  actual_quantity?: number;
  unit?: string;
  source?: DemandSource;
  confidence?: number;
  notes?: string;
}

interface SupplyInput {
  sku: string;
  period?: string;
  opening_stock?: number;
  planned_receipts?: number;
  planned_production?: number;
  capacity_quantity?: number;
  lead_time_days?: number;
  supplier_id?: string;
  unit?: string;
  constraints?: string[];
}

@Injectable()
export class SalesOperationsPlanningService {
  private readonly logger = new Logger(SalesOperationsPlanningService.name);

  constructor(
    @InjectRepository(SopCycle)
    private readonly cycleRepo: Repository<SopCycle>,
    @InjectRepository(DemandPlan)
    private readonly demandRepo: Repository<DemandPlan>,
    @InjectRepository(SupplyPlan)
    private readonly supplyRepo: Repository<SupplyPlan>,
    @InjectRepository(GapAnalysis)
    private readonly gapRepo: Repository<GapAnalysis>,
    @InjectRepository(SopScenario)
    private readonly scenarioRepo: Repository<SopScenario>,
    @InjectRepository(ConsensusDecision)
    private readonly decisionRepo: Repository<ConsensusDecision>,
    @InjectRepository(KpiSnapshot)
    private readonly kpiRepo: Repository<KpiSnapshot>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- helpers

  private orgOf(actor: SopActor): string {
    const orgId = actor?.organization_id;
    if (!orgId) throw new BadRequestException('organization_id is required');
    return orgId;
  }

  private assertPeriod(period: string): string {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new BadRequestException('period must be in YYYY-MM format');
    }
    return period;
  }

  private periodBounds(period: string): { start: string; end: string } {
    this.assertPeriod(period);
    const [year, month] = period.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      start: `${period}-01`,
      end: `${year}-${pad(month)}-${pad(lastDay)}`,
    };
  }

  private daysInPeriod(period: string): number {
    const [year, month] = period.split('-').map(Number);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
      return 30;
    }
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  private assertNotLocked(cycle: SopCycle): void {
    if (LOCKED_STATUSES.includes(cycle.status)) {
      throw new ConflictException(
        `A ${cycle.status} S&OP cycle cannot be modified`,
      );
    }
  }

  private assertTransition(from: SopCycleStatus, to: SopCycleStatus): void {
    if (!SOP_TRANSITIONS[from]?.includes(to)) {
      throw new ConflictException(
        `Invalid S&OP cycle transition: ${from} -> ${to}`,
      );
    }
  }

  private async getCycle(
    orgId: string,
    id: string,
    manager?: EntityManager,
  ): Promise<SopCycle> {
    const repo = manager ? manager.getRepository(SopCycle) : this.cycleRepo;
    const cycle = await repo.findOne({ where: { organization_id: orgId, id } });
    if (!cycle) throw new NotFoundException('S&OP cycle not found');
    return cycle;
  }

  private async nextCycleNumber(orgId: string): Promise<string> {
    const rows = await this.cycleRepo.find({
      where: { organization_id: orgId },
      select: { cycle_number: true } as any,
      take: 100000,
    });
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `SOP-${stamp}-`;
    let max = 0;
    for (const row of rows) {
      const value = String((row as any).cycle_number || '');
      if (!value.startsWith(prefix)) continue;
      const parsed = Number.parseInt(value.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > max) max = parsed;
    }
    return `${prefix}${String(max + 1).padStart(4, '0')}`;
  }

  private async logAudit(params: {
    orgId: string;
    actorId?: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.audit.log({
      organization_id: params.orgId,
      actor_user_id: params.actorId || null,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId,
      metadata: params.metadata || {},
    });
  }

  private emit(orgId: string, topic: string, payload: Record<string, unknown>): void {
    try {
      void this.webhooks?.dispatchEvent(orgId, topic, payload);
    } catch (error) {
      this.logger.warn(`Failed to dispatch ${topic}: ${(error as Error)?.message}`);
    }
  }

  private sanitizeTasks(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value
      .slice(0, 50)
      .map((task) => requireString(task, 'follow_up_task', { max: 300 }) || '')
      .filter(Boolean);
  }

  private sanitizeConstraints(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value
      .slice(0, 50)
      .map((item) => requireString(item, 'constraint', { max: 300 }) || '')
      .filter(Boolean);
  }

  // ------------------------------------------------------------------ cycles

  async createCycle(actor: SopActor, body: any): Promise<SopCycle> {
    requireFields(body, ['period'], 'S&OP cycle');
    const orgId = this.orgOf(actor);
    const period = this.assertPeriod(
      requireString(body.period, 'period', { required: true, min: 7, max: 7 })!,
    );
    const bounds = this.periodBounds(period);
    optionalUuid(body.demand_owner_user_id, 'demand_owner_user_id');
    optionalUuid(body.supply_owner_user_id, 'supply_owner_user_id');

    let saved: SopCycle | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const cycleNumber = await this.nextCycleNumber(orgId);
      try {
        saved = await this.cycleRepo.save(
          this.cycleRepo.create({
            organization_id: orgId,
            cycle_number: cycleNumber,
            period,
            period_start: bounds.start,
            period_end: bounds.end,
            status: 'draft',
            demand_owner_user_id: body.demand_owner_user_id || null,
            supply_owner_user_id: body.supply_owner_user_id || null,
            notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
            created_by: actor.id || null,
          }),
        );
        break;
      } catch (error) {
        if (attempt === 4) throw error;
      }
    }
    const cycle = saved!;
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.cycle_created',
      resourceType: 'sop_cycle',
      resourceId: cycle.id,
      metadata: { cycle_number: cycle.cycle_number, period },
    });
    this.emit(orgId, 'sop.cycle_created', {
      cycle_id: cycle.id,
      cycle_number: cycle.cycle_number,
      period,
    });
    return cycle;
  }

  async listCycles(orgId: string, filters: CycleFilters = {}): Promise<SopCycle[]> {
    const qb = this.cycleRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters?.status) {
      const status = requireEnum(filters.status, 'status', SOP_CYCLE_STATUSES);
      qb.andWhere('c.status = :status', { status });
    }
    if (filters?.q) {
      const q = requireString(filters.q, 'q', { max: 200 })!;
      qb.andWhere(
        '(LOWER(c.cycle_number) LIKE :pattern OR LOWER(c.period) LIKE :pattern)',
        { pattern: `%${q.toLowerCase()}%` },
      );
    }
    return qb.orderBy('c.created_at', 'DESC').take(500).getMany();
  }

  async getCycleDetail(orgId: string, id: string) {
    const cycle = await this.getCycle(orgId, id);
    const [demand, supply, gaps, decisions, scenarios, kpis] = await Promise.all([
      this.demandRepo.find({
        where: { organization_id: orgId, cycle_id: id },
        order: { sku: 'ASC', period: 'ASC' },
        take: 5000,
      }),
      this.supplyRepo.find({
        where: { organization_id: orgId, cycle_id: id },
        order: { sku: 'ASC', period: 'ASC' },
        take: 5000,
      }),
      this.gapRepo.find({
        where: { organization_id: orgId, cycle_id: id },
        order: { sku: 'ASC' },
        take: 5000,
      }),
      this.decisionRepo.find({
        where: { organization_id: orgId, cycle_id: id },
        order: { decided_at: 'DESC' },
        take: 500,
      }),
      this.scenarioRepo.find({
        where: { organization_id: orgId, cycle_id: id },
        order: { created_at: 'DESC' },
        take: 500,
      }),
      this.listKpiSnapshots(orgId, id),
    ]);
    return {
      cycle,
      demand_plans: demand,
      supply_plans: supply,
      gaps,
      decisions,
      scenarios,
      kpi_snapshots: kpis,
    };
  }

  async updateCycle(actor: SopActor, id: string, body: any): Promise<SopCycle> {
    requireFields(body, [], 'S&OP cycle update');
    const orgId = this.orgOf(actor);
    const cycle = await this.getCycle(orgId, id);
    this.assertNotLocked(cycle);

    if (body.period !== undefined) {
      const period = this.assertPeriod(
        requireString(body.period, 'period', { required: true, min: 7, max: 7 })!,
      );
      const bounds = this.periodBounds(period);
      cycle.period = period;
      cycle.period_start = bounds.start;
      cycle.period_end = bounds.end;
    }
    if (body.notes !== undefined) {
      cycle.notes = requireString(body.notes, 'notes', { max: 4000 }) || '';
    }
    if (body.demand_owner_user_id !== undefined) {
      optionalUuid(body.demand_owner_user_id, 'demand_owner_user_id');
      cycle.demand_owner_user_id = body.demand_owner_user_id || null;
    }
    if (body.supply_owner_user_id !== undefined) {
      optionalUuid(body.supply_owner_user_id, 'supply_owner_user_id');
      cycle.supply_owner_user_id = body.supply_owner_user_id || null;
    }
    const saved = await this.cycleRepo.save(cycle);
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.cycle_updated',
      resourceType: 'sop_cycle',
      resourceId: id,
      metadata: { period: saved.period, status: saved.status },
    });
    this.emit(orgId, 'sop.cycle_updated', { cycle_id: id, period: saved.period });
    return saved;
  }

  async transitionCycle(
    actor: SopActor,
    id: string,
    status: string,
    notes?: string,
  ): Promise<SopCycle> {
    const target = requireEnum(status, 'status', SOP_CYCLE_STATUSES);
    const noteText = requireString(notes, 'notes', { max: 2000 }) || '';
    const orgId = this.orgOf(actor);
    const cycle = await this.getCycle(orgId, id);
    this.assertTransition(cycle.status, target);
    const from = cycle.status;
    cycle.status = target;
    if (target === 'approved') {
      cycle.approved_at = new Date();
      cycle.approved_by = actor.id || null;
    }
    if (noteText) {
      cycle.notes = `${cycle.notes || ''}\n${noteText}`.trim().slice(0, 4000);
    }
    const saved = await this.cycleRepo.save(cycle);
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.cycle_transitioned',
      resourceType: 'sop_cycle',
      resourceId: id,
      metadata: { from, to: target, notes: noteText },
    });
    this.emit(orgId, 'sop.cycle_transitioned', {
      cycle_id: id,
      cycle_number: saved.cycle_number,
      from,
      to: target,
    });
    return saved;
  }

  // ------------------------------------------------------------ demand/supply

  private async addBulk<T extends { id: string }>(
    orgId: string,
    cycleId: string,
    rows: unknown,
    label: string,
    normalize: (row: any, period: string, index: number) => any,
    repository: 'demand' | 'supply',
  ): Promise<T[]> {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException(`${label} must be a non-empty array`);
    }
    if (rows.length > MAX_BULK_ROWS) {
      throw new BadRequestException(`${label} cannot exceed ${MAX_BULK_ROWS} rows`);
    }
    const cycle = await this.getCycle(orgId, cycleId);
    this.assertNotLocked(cycle);
    const normalized = rows.map((row, index) => {
      requireFields(row, ['sku'], `${label}[${index}]`);
      return normalize(row, cycle.period, index);
    });

    return this.dataSource.transaction(async (manager) => {
      const repo: Repository<any> =
        repository === 'demand'
          ? manager.getRepository(DemandPlan)
          : manager.getRepository(SupplyPlan);
      const existing = await repo.find({
        where: { organization_id: orgId, cycle_id: cycleId },
        take: MAX_BULK_ROWS * 2,
      });
      const byKey = new Map<string, string>();
      for (const item of existing as any[]) {
        byKey.set(`${item.sku}|${item.period}`, item.id);
      }
      const entities = normalized.map((item) => {
        const key = `${item.sku}|${item.period}`;
        const id = byKey.get(key);
        return repo.create({ ...item, ...(id ? { id } : {}), organization_id: orgId, cycle_id: cycleId } as any) as unknown as T;
      });
      return repo.save(entities as any) as unknown as T[];
    });
  }

  async addDemandPlans(
    actor: SopActor,
    cycleId: string,
    rows: unknown,
  ): Promise<DemandPlan[]> {
    const orgId = this.orgOf(actor);
    const saved = await this.addBulk<DemandPlan>(
      orgId,
      cycleId,
      rows,
      'demand plans',
      (row, cyclePeriod, index) => {
        const sku = requireString(row.sku, `demand[${index}].sku`, {
          required: true,
          max: 80,
        })!;
        const period = row.period
          ? this.assertPeriod(
              requireString(row.period, `demand[${index}].period`, {
                required: true,
                min: 7,
                max: 7,
              })!,
            )
          : cyclePeriod;
        return {
          sku,
          period,
          category: requireString(row.category, `demand[${index}].category`, {
            max: 80,
          }) || '',
          forecast_quantity: round2(
            requireNumber(row.forecast_quantity, `demand[${index}].forecast_quantity`, {
              min: 0,
            }) || 0,
          ),
          pipeline_quantity: round2(
            requireNumber(row.pipeline_quantity, `demand[${index}].pipeline_quantity`, {
              min: 0,
            }) || 0,
          ),
          actual_quantity: round2(
            requireNumber(row.actual_quantity, `demand[${index}].actual_quantity`, {
              min: 0,
            }) || 0,
          ),
          unit: requireString(row.unit, `demand[${index}].unit`, { max: 20 }) || 'pcs',
          source: row.source
            ? requireEnum(row.source, `demand[${index}].source`, DEMAND_SOURCES)
            : 'manual',
          confidence: Math.round(
            requireNumber(row.confidence ?? 70, `demand[${index}].confidence`, {
              min: 0,
              max: 100,
            })!,
          ),
          notes: requireString(row.notes, `demand[${index}].notes`, { max: 2000 }) || '',
        };
      },
      'demand',
    );
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.demand_plans_added',
      resourceType: 'sop_cycle',
      resourceId: cycleId,
      metadata: { rows: saved.length },
    });
    this.emit(orgId, 'sop.demand_plans_added', {
      cycle_id: cycleId,
      rows: saved.length,
    });
    return saved;
  }

  async listDemand(orgId: string, cycleId: string): Promise<DemandPlan[]> {
    return this.demandRepo.find({
      where: { organization_id: orgId, cycle_id: cycleId },
      order: { sku: 'ASC', period: 'ASC' },
      take: 5000,
    });
  }

  async addSupplyPlans(
    actor: SopActor,
    cycleId: string,
    rows: unknown,
  ): Promise<SupplyPlan[]> {
    const orgId = this.orgOf(actor);
    const saved = await this.addBulk<SupplyPlan>(
      orgId,
      cycleId,
      rows,
      'supply plans',
      (row, cyclePeriod, index) => {
        const sku = requireString(row.sku, `supply[${index}].sku`, {
          required: true,
          max: 80,
        })!;
        const period = row.period
          ? this.assertPeriod(
              requireString(row.period, `supply[${index}].period`, {
                required: true,
                min: 7,
                max: 7,
              })!,
            )
          : cyclePeriod;
        optionalUuid(row.supplier_id, `supply[${index}].supplier_id`);
        return {
          sku,
          period,
          opening_stock: round2(
            requireNumber(row.opening_stock, `supply[${index}].opening_stock`, {
              min: 0,
            }) || 0,
          ),
          planned_receipts: round2(
            requireNumber(row.planned_receipts, `supply[${index}].planned_receipts`, {
              min: 0,
            }) || 0,
          ),
          planned_production: round2(
            requireNumber(row.planned_production, `supply[${index}].planned_production`, {
              min: 0,
            }) || 0,
          ),
          capacity_quantity: round2(
            requireNumber(row.capacity_quantity, `supply[${index}].capacity_quantity`, {
              min: 0,
            }) || 0,
          ),
          lead_time_days: Math.round(
            requireNumber(row.lead_time_days, `supply[${index}].lead_time_days`, {
              min: 0,
              max: 3650,
            }) || 0,
          ),
          supplier_id: row.supplier_id || null,
          unit: requireString(row.unit, `supply[${index}].unit`, { max: 20 }) || 'pcs',
          constraints: this.sanitizeConstraints(row.constraints),
        };
      },
      'supply',
    );
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.supply_plans_added',
      resourceType: 'sop_cycle',
      resourceId: cycleId,
      metadata: { rows: saved.length },
    });
    this.emit(orgId, 'sop.supply_plans_added', {
      cycle_id: cycleId,
      rows: saved.length,
    });
    return saved;
  }

  async listSupply(orgId: string, cycleId: string): Promise<SupplyPlan[]> {
    return this.supplyRepo.find({
      where: { organization_id: orgId, cycle_id: cycleId },
      order: { sku: 'ASC', period: 'ASC' },
      take: 5000,
    });
  }

  async listGaps(orgId: string, cycleId: string): Promise<GapAnalysis[]> {
    return this.gapRepo.find({
      where: { organization_id: orgId, cycle_id: cycleId },
      order: { sku: 'ASC' },
      take: 5000,
    });
  }

  // ----------------------------------------------------------- reconciliation

  async runReconciliation(actor: SopActor, cycleId: string) {
    const orgId = this.orgOf(actor);
    const cycle = await this.getCycle(orgId, cycleId);
    this.assertNotLocked(cycle);
    const days = this.daysInPeriod(cycle.period);
    const [demand, supply, scenarios] = await Promise.all([
      this.listDemand(orgId, cycleId),
      this.listSupply(orgId, cycleId),
      this.scenarioRepo.find({
        where: { organization_id: orgId, cycle_id: cycleId },
        take: 500,
      }),
    ]);
    const rows = reconcilePlans(demand, supply, days);
    const supplyBySku = new Map(supply.map((row) => [row.sku, row]));
    const feasibility = rows.map((row) => {
      const result = capacityFeasibility(
        (supplyBySku.get(row.sku) || {}) as any,
        row.gap_quantity,
        days,
      );
      if (!result.feasible) {
        row.recommendation = `${row.recommendation}; ${result.reasons.join('; ')}`;
      }
      return { sku: row.sku, ...result };
    });
    const kpis: SopKpiMetrics = aggregateKpis(rows, scenarios);
    const capturedAt = new Date();
    const captureDay = capturedAt.toISOString().slice(0, 10);

    await this.dataSource.transaction(async (manager) => {
      const gapRepo = manager.getRepository(GapAnalysis);
      await gapRepo.delete({ organization_id: orgId, cycle_id: cycleId });
      const gapEntities = rows.map((row) =>
        gapRepo.create({
          organization_id: orgId,
          cycle_id: cycleId,
          sku: row.sku,
          demand_quantity: row.demand_quantity,
          supply_quantity: row.supply_quantity,
          gap_quantity: row.gap_quantity,
          coverage_days: row.coverage_days,
          fill_rate: row.fill_rate,
          severity: row.severity as GapSeverity,
          recommendation: row.recommendation,
          computed_at: capturedAt,
        }),
      );
      if (gapEntities.length > 0) await gapRepo.save(gapEntities);

      const kpiRepo = manager.getRepository(KpiSnapshot);
      await kpiRepo.delete({
        organization_id: orgId,
        cycle_id: cycleId,
        capture_day: captureDay,
      });
      await kpiRepo.save(
        kpiRepo.create({
          organization_id: orgId,
          cycle_id: cycleId,
          metrics: kpis,
          captured_at: capturedAt,
          capture_day: captureDay,
        }),
      );

      if (cycle.status === 'data_collection') {
        await manager.getRepository(SopCycle).update(
          { id: cycleId, organization_id: orgId },
          { status: 'reconciled' },
        );
      }
    });

    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.reconciliation_run',
      resourceType: 'sop_cycle',
      resourceId: cycleId,
      metadata: { skus: rows.length, at_risk_skus: kpis.at_risk_skus },
    });
    this.emit(orgId, 'sop.reconciliation_run', {
      cycle_id: cycleId,
      cycle_number: cycle.cycle_number,
      skus: rows.length,
      at_risk_skus: kpis.at_risk_skus,
    });
    return {
      cycle_id: cycleId,
      period: cycle.period,
      days_in_period: days,
      gaps: rows,
      feasibility,
      kpis,
    };
  }

  // ---------------------------------------------------------------- scenarios

  async createScenario(actor: SopActor, body: any): Promise<SopScenario> {
    requireFields(body, ['cycle_id', 'name'], 'S&OP scenario');
    const orgId = this.orgOf(actor);
    requireUuid(body.cycle_id, 'cycle_id');
    const cycleId = body.cycle_id as string;
    await this.getCycle(orgId, cycleId);
    const name = requireString(body.name, 'name', { required: true, max: 160 })!;
    const saved = await this.scenarioRepo.save(
      this.scenarioRepo.create({
        organization_id: orgId,
        cycle_id: cycleId,
        name,
        demand_multiplier: round2(
          requireNumber(body.demand_multiplier ?? 1, 'demand_multiplier', {
            min: 0,
            max: 100,
          })!,
        ),
        supply_multiplier: round2(
          requireNumber(body.supply_multiplier ?? 1, 'supply_multiplier', {
            min: 0,
            max: 100,
          })!,
        ),
        lead_time_delta_days: round2(
          requireNumber(body.lead_time_delta_days ?? 0, 'lead_time_delta_days', {
            min: -3650,
            max: 3650,
          })!,
        ),
        price_multiplier: round2(
          requireNumber(body.price_multiplier ?? 1, 'price_multiplier', {
            min: 0,
            max: 100,
          })!,
        ),
        status: 'draft',
        results_json: {},
        created_by: actor.id || null,
      }),
    );
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.scenario_created',
      resourceType: 'sop_scenario',
      resourceId: saved.id,
      metadata: { name, cycle_id: cycleId },
    });
    this.emit(orgId, 'sop.scenario_created', {
      scenario_id: saved.id,
      cycle_id: cycleId,
      name,
    });
    return saved;
  }

  async listScenarios(orgId: string, cycleId: string): Promise<SopScenario[]> {
    return this.scenarioRepo.find({
      where: { organization_id: orgId, cycle_id: cycleId },
      order: { created_at: 'DESC' },
      take: 500,
    });
  }

  async runScenario(actor: SopActor, id: string): Promise<SopScenario> {
    const orgId = this.orgOf(actor);
    const scenario = await this.scenarioRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!scenario) throw new NotFoundException('S&OP scenario not found');
    const cycle = await this.getCycle(orgId, scenario.cycle_id);
    const [demand, supply] = await Promise.all([
      this.listDemand(orgId, scenario.cycle_id),
      this.listSupply(orgId, scenario.cycle_id),
    ]);
    const baseBySku = new Map<string, ScenarioBasePlan>();
    for (const row of demand) {
      baseBySku.set(row.sku, {
        sku: row.sku,
        demand_quantity: round2(row.forecast_quantity + row.pipeline_quantity),
        supply_quantity: 0,
      });
    }
    for (const row of supply) {
      const base = baseBySku.get(row.sku) || {
        sku: row.sku,
        demand_quantity: 0,
        supply_quantity: 0,
      };
      base.supply_quantity = round2(
        Number(base.supply_quantity || 0) +
          row.opening_stock +
          row.planned_receipts +
          row.planned_production,
      );
      baseBySku.set(row.sku, base);
    }
    const results = simulateScenario(
      Array.from(baseBySku.values()),
      {
        demand_multiplier: scenario.demand_multiplier,
        supply_multiplier: scenario.supply_multiplier,
        lead_time_delta_days: scenario.lead_time_delta_days,
        price_multiplier: scenario.price_multiplier,
      },
      this.daysInPeriod(cycle.period),
    );
    scenario.results_json = results as any;
    scenario.status = 'evaluated';
    const saved = await this.scenarioRepo.save(scenario);
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.scenario_evaluated',
      resourceType: 'sop_scenario',
      resourceId: id,
      metadata: { name: saved.name, demand: results.demand, gap: results.gap },
    });
    this.emit(orgId, 'sop.scenario_evaluated', {
      scenario_id: id,
      cycle_id: saved.cycle_id,
      name: saved.name,
    });
    return saved;
  }

  // ---------------------------------------------------------------- consensus

  async recordConsensus(
    actor: SopActor,
    cycleId: string,
    body: any,
  ): Promise<ConsensusDecision> {
    requireFields(body, ['decision', 'rationale'], 'consensus decision');
    const orgId = this.orgOf(actor);
    const decision = requireEnum(
      body.decision,
      'decision',
      CONSENSUS_DECISIONS,
    ) as ConsensusDecisionType;
    const rationale = requireString(body.rationale, 'rationale', {
      required: true,
      min: 3,
      max: 4000,
    })!;
    const followUpTasks = this.sanitizeTasks(body.follow_up_tasks);
    const cycle = await this.getCycle(orgId, cycleId);
    this.assertNotLocked(cycle);
    const target: SopCycleStatus = decision === 'accept' ? 'approved' : 'consensus';
    this.assertTransition(cycle.status, target);
    const from = cycle.status;

    let saved: ConsensusDecision | null = null;
    await this.dataSource.transaction(async (manager) => {
      const decisionRepo = manager.getRepository(ConsensusDecision);
      saved = await decisionRepo.save(
        decisionRepo.create({
          organization_id: orgId,
          cycle_id: cycleId,
          decision,
          rationale,
          decided_by: actor.id || null,
          decided_at: new Date(),
          follow_up_tasks: followUpTasks,
        }),
      );
      const patch: Partial<SopCycle> = { status: target };
      if (target === 'approved') {
        patch.approved_at = new Date();
        patch.approved_by = actor.id || null;
      }
      await manager.getRepository(SopCycle).update(
        { id: cycleId, organization_id: orgId },
        patch,
      );
    });
    const decisionEntity = saved!;
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.consensus_recorded',
      resourceType: 'sop_consensus_decision',
      resourceId: decisionEntity.id,
      metadata: {
        cycle_id: cycleId,
        decision,
        from,
        to: target,
        follow_up_tasks: followUpTasks.length,
      },
    });
    this.emit(orgId, 'sop.consensus_recorded', {
      cycle_id: cycleId,
      decision_id: decisionEntity.id,
      decision,
      status: target,
    });
    return decisionEntity;
  }

  async listDecisions(
    orgId: string,
    cycleId: string,
  ): Promise<ConsensusDecision[]> {
    return this.decisionRepo.find({
      where: { organization_id: orgId, cycle_id: cycleId },
      order: { decided_at: 'DESC' },
      take: 500,
    });
  }

  async publishCycle(actor: SopActor, id: string): Promise<SopCycle> {
    const orgId = this.orgOf(actor);
    const cycle = await this.getCycle(orgId, id);
    if (cycle.status !== 'approved') {
      throw new ConflictException(
        `Only an approved S&OP cycle can be published (current: ${cycle.status})`,
      );
    }
    this.assertTransition(cycle.status, 'published');
    cycle.status = 'published';
    const saved = await this.cycleRepo.save(cycle);
    await this.logAudit({
      orgId,
      actorId: actor.id,
      action: 'sop.cycle_published',
      resourceType: 'sop_cycle',
      resourceId: id,
      metadata: { cycle_number: saved.cycle_number, period: saved.period },
    });
    this.emit(orgId, 'sop.cycle_published', {
      cycle_id: id,
      cycle_number: saved.cycle_number,
      period: saved.period,
    });
    return saved;
  }

  // ------------------------------------------------------------ summary / KPI

  async getSummary(orgId: string) {
    const [cycles, gaps] = await Promise.all([
      this.cycleRepo.find({
        where: { organization_id: orgId },
        order: { created_at: 'DESC' },
        take: 1000,
      }),
      this.gapRepo.find({
        where: { organization_id: orgId },
        take: 100000,
      }),
    ]);
    const byStatus: Record<SopCycleStatus, number> = SOP_CYCLE_STATUSES.reduce(
      (acc, status) => {
        acc[status] = 0;
        return acc;
      },
      {} as Record<SopCycleStatus, number>,
    );
    const latestByPeriod = new Map<string, SopCycle>();
    for (const cycle of cycles) {
      byStatus[cycle.status] = (byStatus[cycle.status] || 0) + 1;
      const current = latestByPeriod.get(cycle.period);
      const created = new Date(cycle.created_at).getTime();
      if (!current || created > new Date(current.created_at).getTime()) {
        latestByPeriod.set(cycle.period, cycle);
      }
    }
    const latestIds = new Set(Array.from(latestByPeriod.values()).map((c) => c.id));
    const latestGaps = gaps.filter((gap) => latestIds.has(gap.cycle_id));
    const atRiskSkus = Array.from(
      new Set(
        latestGaps
          .filter((gap) => gap.severity === 'at_risk' || gap.severity === 'critical')
          .map((gap) => gap.sku),
      ),
    ).sort();
    const kpis = aggregateKpis(latestGaps, []);
    return {
      total_cycles: cycles.length,
      by_status: byStatus,
      published_cycles: byStatus.published || 0,
      latest_cycle_count: latestIds.size,
      at_risk_skus: atRiskSkus.length,
      at_risk_sku_list: atRiskSkus.slice(0, 50),
      average_fill_rate: kpis.average_fill_rate,
      total_gap_quantity: kpis.total_gap,
    };
  }

  async listKpiSnapshots(
    orgId: string,
    cycleId?: string,
  ): Promise<KpiSnapshot[]> {
    const where: any = { organization_id: orgId };
    if (cycleId) where.cycle_id = cycleId;
    return this.kpiRepo.find({
      where,
      order: { captured_at: 'DESC' },
      take: 300,
    });
  }

  // ------------------------------------------------------------------ export

  async exportGapsCsv(orgId: string, cycleId: string) {
    const cycle = await this.getCycle(orgId, cycleId);
    const gaps = await this.listGaps(orgId, cycleId);
    const escape = (value: unknown): string => {
      if (value === null || value === undefined) return '';
      let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return /[,"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const headers = [
      'SKU',
      'Demand Quantity',
      'Supply Quantity',
      'Gap Quantity',
      'Coverage Days',
      'Fill Rate',
      'Severity',
      'Recommendation',
      'Computed At',
    ];
    const rows = gaps.map((gap) =>
      [
        gap.sku,
        gap.demand_quantity,
        gap.supply_quantity,
        gap.gap_quantity,
        gap.coverage_days,
        gap.fill_rate,
        gap.severity,
        gap.recommendation,
        gap.computed_at,
      ]
        .map(escape)
        .join(','),
    );
    return {
      filename: `sop-gaps-${cycle.cycle_number}-${new Date().toISOString().slice(0, 10)}.csv`,
      content: [headers.join(','), ...rows].join('\n'),
      mime_type: 'text/csv',
    };
  }
}
