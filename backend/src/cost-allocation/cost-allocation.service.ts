import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  allocateCost,
  allocationHash,
  computeVariance,
  DriverMode,
  PeriodFrequency,
} from './cost-allocation-math.util';
import {
  AllocationLineEntity,
  AllocationRun,
  AllocationRunStatus,
  CostAllocationEvent,
  CostAllocationRule,
  CostCenterBudget,
  CostPool,
  CostPoolStatus,
} from './entities';

export interface CreatePoolDto {
  code?: string;
  name: string;
  description?: string;
  period: string;
  total_amount: number;
  currency?: string;
  frequency?: PeriodFrequency;
  metadata?: Record<string, any>;
}

export interface CreateRuleDto {
  pool_id: string;
  name: string;
  driver_mode: DriverMode;
  source_type: string;
  priority?: number;
  enabled?: boolean;
  config?: Record<string, any>;
}

export interface AllocationTargetDto {
  id: string;
  label?: string;
  target_type?: string;
  quantity?: number;
  value?: number;
  usage?: number;
  weight?: number;
}

export interface CreateRunDto {
  pool_id: string;
  rule_id?: string;
  targets: AllocationTargetDto[];
  driver_mode?: DriverMode;
}

export interface BudgetDto {
  center_code: string;
  center_name?: string;
  period: string;
  budget_amount: number;
  currency?: string;
}

const DRIVER_MODES: DriverMode[] = ['equal', 'quantity', 'value', 'usage', 'weight'];
const FREQUENCIES: PeriodFrequency[] = ['monthly', 'quarterly', 'annually'];

@Injectable()
export class CostAllocationService {
  constructor(
    @InjectRepository(CostPool) private poolRepo: Repository<CostPool>,
    @InjectRepository(CostAllocationRule) private ruleRepo: Repository<CostAllocationRule>,
    @InjectRepository(AllocationRun) private runRepo: Repository<AllocationRun>,
    @InjectRepository(AllocationLineEntity) private lineRepo: Repository<AllocationLineEntity>,
    @InjectRepository(CostCenterBudget) private budgetRepo: Repository<CostCenterBudget>,
    @InjectRepository(CostAllocationEvent) private eventRepo: Repository<CostAllocationEvent>,
    private dataSource: DataSource,
    private auditService: AuditService,
    private eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------- pools

  async createPool(orgId: string, dto: CreatePoolDto, userId: string): Promise<CostPool> {
    requireFields(dto, ['name', 'period', 'total_amount']);
    const name = requireString(dto.name, 'name', { required: true, min: 2, max: 255 })!;
    const amount = requireNumber(dto.total_amount, 'total_amount', { required: true, min: 0 })!;
    const frequency = requireEnum(dto.frequency || 'monthly', 'frequency', FREQUENCIES);
    const code = requireString(dto.code, 'code', { max: 64 }) || this.generateCode();
    const currency = requireString(dto.currency, 'currency', { max: 8 }) || 'INR';

    const existing = await this.poolRepo.findOne({ where: { organization_id: orgId, code } });
    if (existing) throw new ConflictException('A cost pool with this code already exists');

    const pool = this.poolRepo.create({
      organization_id: orgId,
      code,
      name,
      description: requireString(dto.description, 'description', { max: 2000 }),
      period_key: this.resolvePeriodKey(dto.period, frequency),
      total_amount: amount,
      currency,
      frequency,
      status: CostPoolStatus.DRAFT,
      created_by: userId,
      metadata: dto.metadata || {},
    });
    await this.poolRepo.save(pool);
    await this.audit(orgId, userId, 'cost-allocation.pool.created', 'cost_pool', pool.id, { code, amount });
    this.emit('cost-allocation.pool.created', orgId, { pool });
    return pool;
  }

  async listPools(orgId: string, page = 1, limit = 20, status?: string) {
    const qb = this.poolRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId })
      .orderBy('p.created_at', 'DESC')
      .skip((Math.max(1, page) - 1) * Math.min(100, limit))
      .take(Math.min(100, limit));
    if (status) qb.andWhere('p.status = :status', { status });
    const [data, total] = await qb.getManyAndCount();
    return { data, meta: { total, page, limit, total_pages: Math.ceil(total / Math.min(100, limit)) } };
  }

  async getPool(orgId: string, id: string): Promise<CostPool> {
    requireUuid(id, 'id');
    const pool = await this.poolRepo.findOne({ where: { id, organization_id: orgId } });
    if (!pool) throw new NotFoundException('Cost pool not found');
    return pool;
  }

  // ---------------------------------------------------------------- rules

  async createRule(orgId: string, dto: CreateRuleDto, userId: string): Promise<CostAllocationRule> {
    requireFields(dto, ['pool_id', 'name', 'driver_mode', 'source_type']);
    requireUuid(dto.pool_id, 'pool_id');
    await this.getPool(orgId, dto.pool_id);
    const rule = this.ruleRepo.create({
      organization_id: orgId,
      pool_id: dto.pool_id,
      name: requireString(dto.name, 'name', { required: true, min: 2, max: 255 })!,
      driver_mode: requireEnum(dto.driver_mode, 'driver_mode', DRIVER_MODES),
      source_type: requireString(dto.source_type, 'source_type', { required: true, max: 40 })!,
      priority: requireNumber(dto.priority, 'priority', { min: 0, max: 10000 }) ?? 100,
      enabled: dto.enabled !== false,
      config: dto.config || {},
    });
    await this.ruleRepo.save(rule);
    await this.audit(orgId, userId, 'cost-allocation.rule.created', 'allocation_rule', rule.id, { pool_id: rule.pool_id });
    return rule;
  }

  async listRules(orgId: string, poolId?: string): Promise<CostAllocationRule[]> {
    const where: Record<string, any> = { organization_id: orgId };
    if (poolId) where.pool_id = poolId;
    return this.ruleRepo.find({ where, order: { priority: 'DESC' } });
  }

  // ---------------------------------------------------------------- runs

  /** Pure preview: computes the allocation without persisting anything. */
  async previewRun(orgId: string, dto: CreateRunDto) {
    const pool = await this.getPool(orgId, dto.pool_id);
    if (!Array.isArray(dto.targets) || dto.targets.length === 0) {
      throw new BadRequestException('At least one allocation target is required');
    }
    if (dto.targets.length > 2000) throw new BadRequestException('Too many allocation targets (max 2000)');
    const seen = new Set<string>();
    for (const target of dto.targets) {
      requireUuid(target.id, 'target id');
      if (seen.has(target.id)) throw new BadRequestException(`Duplicate allocation target: ${target.id}`);
      seen.add(target.id);
    }
    const mode = dto.rule_id
      ? (await this.getRule(orgId, dto.rule_id)).driver_mode
      : requireEnum(dto.driver_mode || 'equal', 'driver_mode', DRIVER_MODES);
    const result = allocateCost({
      total: Number(pool.total_amount),
      targets: dto.targets.map((t) => ({
        id: t.id,
        quantity: t.quantity,
        value: t.value,
        usage: t.usage,
        weight: t.weight,
      })),
      mode,
    });
    return {
      pool_id: pool.id,
      period_key: pool.period_key,
      driver_mode: mode,
      currency: pool.currency,
      ...result,
      hash: allocationHash(result.lines),
    };
  }

  async createRun(orgId: string, dto: CreateRunDto, userId: string): Promise<AllocationRun> {
    const preview = await this.previewRun(orgId, dto);
    if (!preview.parity) throw new BadRequestException('Allocation did not balance; run rejected');

    const run = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.getRepository(AllocationRun).save(
        manager.getRepository(AllocationRun).create({
          organization_id: orgId,
          pool_id: preview.pool_id,
          rule_id: dto.rule_id || null,
          period_key: preview.period_key,
          status: AllocationRunStatus.DRAFT,
          total_amount: Number(preview.allocated) + Number(preview.residual),
          allocated_amount: preview.allocated,
          residual: preview.residual,
          allocation_hash: preview.hash,
          created_by: userId,
        }),
      );
      const lineRepo = manager.getRepository(AllocationLineEntity);
      const labelById = new Map(dto.targets.map((t) => [t.id, t.label]));
      const typeById = new Map(dto.targets.map((t) => [t.id, t.target_type || 'cost_center']));
      await lineRepo.save(
        preview.lines.map((line) =>
          lineRepo.create({
            organization_id: orgId,
            run_id: saved.id,
            target_id: line.target_id,
            target_type: typeById.get(line.target_id) || 'cost_center',
            target_label: labelById.get(line.target_id) || null,
            driver_value: line.driver,
            share_bps: line.share_bps,
            amount: line.amount,
            currency: preview.currency,
          }),
        ),
      );
      await manager.getRepository(CostPool).update(
        { id: preview.pool_id, organization_id: orgId },
        { status: CostPoolStatus.ALLOCATED },
      );
      await manager.getRepository(CostAllocationEvent).save(
        manager.getRepository(CostAllocationEvent).create({
          organization_id: orgId,
          pool_id: preview.pool_id,
          run_id: saved.id,
          action: 'run.created',
          actor_user_id: userId,
          metadata: { hash: preview.hash, lines: preview.lines.length },
        }),
      );
      return saved;
    });

    await this.audit(orgId, userId, 'cost-allocation.run.created', 'allocation_run', run.id, { pool_id: run.pool_id });
    this.emit('cost-allocation.run.created', orgId, { run });
    return run;
  }

  async approveRun(orgId: string, runId: string, userId: string): Promise<AllocationRun> {
    const run = await this.getRun(orgId, runId);
    if (run.status !== AllocationRunStatus.DRAFT) {
      throw new BadRequestException('Only draft runs can be approved');
    }
    if (run.created_by && run.created_by === userId) {
      throw new ForbiddenException('The creator cannot approve their own allocation run');
    }
    run.status = AllocationRunStatus.APPROVED;
    run.approved_by = userId;
    await this.runRepo.save(run);
    await this.appendEvent(orgId, run.pool_id, run.id, 'run.approved', userId, {});
    await this.audit(orgId, userId, 'cost-allocation.run.approved', 'allocation_run', run.id, {});
    this.emit('cost-allocation.run.approved', orgId, { run });
    return run;
  }

  /** Posts an approved run to cost-centre budgets. Idempotent once posted. */
  async postRun(orgId: string, runId: string, userId: string): Promise<AllocationRun> {
    const run = await this.getRun(orgId, runId);
    if (run.status === AllocationRunStatus.POSTED) return run;
    if (run.status !== AllocationRunStatus.APPROVED) {
      throw new BadRequestException('Only approved runs can be posted');
    }

    await this.dataSource.transaction(async (manager) => {
      const lines = await manager.getRepository(AllocationLineEntity).find({
        where: { organization_id: orgId, run_id: runId },
      });
      const budgetRepo = manager.getRepository(CostCenterBudget);
      for (const line of lines) {
        const budget = await budgetRepo.findOne({
          where: { organization_id: orgId, center_code: line.target_id, period_key: run.period_key },
        });
        if (budget) {
          budget.actual_amount = Number(budget.actual_amount) + Number(line.amount);
          await budgetRepo.save(budget);
        }
      }
      await manager.getRepository(AllocationRun).update(
        { id: runId, organization_id: orgId },
        { status: AllocationRunStatus.POSTED, posted_at: new Date() },
      );
      await manager.getRepository(CostPool).update(
        { id: run.pool_id, organization_id: orgId },
        { status: CostPoolStatus.POSTED },
      );
      await manager.getRepository(CostAllocationEvent).save(
        manager.getRepository(CostAllocationEvent).create({
          organization_id: orgId,
          pool_id: run.pool_id,
          run_id: run.id,
          action: 'run.posted',
          actor_user_id: userId,
          metadata: { lines: lines.length, amount: run.allocated_amount },
        }),
      );
    });

    const posted = await this.getRun(orgId, runId);
    await this.audit(orgId, userId, 'cost-allocation.run.posted', 'allocation_run', runId, {});
    this.emit('cost-allocation.run.posted', orgId, { run: posted });
    return posted;
  }

  async voidRun(orgId: string, runId: string, userId: string): Promise<AllocationRun> {
    const run = await this.getRun(orgId, runId);
    if (run.status === AllocationRunStatus.POSTED || run.status === AllocationRunStatus.VOID) {
      throw new BadRequestException('A posted or void run cannot be voided');
    }
    run.status = AllocationRunStatus.VOID;
    await this.runRepo.save(run);
    await this.appendEvent(orgId, run.pool_id, run.id, 'run.voided', userId, {});
    await this.audit(orgId, userId, 'cost-allocation.run.voided', 'allocation_run', run.id, {});
    return run;
  }

  async getRun(orgId: string, id: string): Promise<AllocationRun> {
    requireUuid(id, 'id');
    const run = await this.runRepo.findOne({ where: { id, organization_id: orgId } });
    if (!run) throw new NotFoundException('Allocation run not found');
    return run;
  }

  async listRuns(orgId: string, page = 1, limit = 20, status?: string) {
    const qb = this.runRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId })
      .orderBy('r.created_at', 'DESC')
      .skip((Math.max(1, page) - 1) * Math.min(100, limit))
      .take(Math.min(100, limit));
    if (status) qb.andWhere('r.status = :status', { status });
    const [data, total] = await qb.getManyAndCount();
    return { data, meta: { total, page, limit, total_pages: Math.ceil(total / Math.min(100, limit)) } };
  }

  async getRunLines(orgId: string, runId: string): Promise<AllocationLineEntity[]> {
    await this.getRun(orgId, runId);
    return this.lineRepo.find({ where: { organization_id: orgId, run_id: runId }, order: { amount: 'DESC' } });
  }

  async getRunTimeline(orgId: string, runId: string): Promise<CostAllocationEvent[]> {
    await this.getRun(orgId, runId);
    return this.eventRepo.find({ where: { organization_id: orgId, run_id: runId }, order: { created_at: 'ASC' } });
  }

  // -------------------------------------------------------------- budgets

  async upsertBudget(orgId: string, dto: BudgetDto, userId: string): Promise<CostCenterBudget> {
    requireFields(dto, ['center_code', 'period', 'budget_amount']);
    const centerCode = requireString(dto.center_code, 'center_code', { required: true, min: 1, max: 64 })!;
    const period = requireString(dto.period, 'period', { required: true, max: 20 })!;
    const amount = requireNumber(dto.budget_amount, 'budget_amount', { required: true, min: 0 })!;
    const budget = await this.budgetRepo.findOne({
      where: { organization_id: orgId, center_code: centerCode, period_key: period },
    });
    if (budget) {
      budget.budget_amount = amount;
      budget.center_name = requireString(dto.center_name, 'center_name', { max: 255 }) || budget.center_name;
      await this.budgetRepo.save(budget);
      await this.audit(orgId, userId, 'cost-allocation.budget.updated', 'cost_center_budget', budget.id, { amount });
      return budget;
    }
    const created = this.budgetRepo.create({
      organization_id: orgId,
      center_code: centerCode,
      center_name: requireString(dto.center_name, 'center_name', { max: 255 }),
      period_key: period,
      budget_amount: amount,
      actual_amount: 0,
      currency: requireString(dto.currency, 'currency', { max: 8 }) || 'INR',
    });
    await this.budgetRepo.save(created);
    await this.audit(orgId, userId, 'cost-allocation.budget.created', 'cost_center_budget', created.id, { amount });
    return created;
  }

  async listBudgets(orgId: string, period?: string): Promise<CostCenterBudget[]> {
    const where: Record<string, any> = { organization_id: orgId };
    if (period) where.period_key = period;
    return this.budgetRepo.find({ where, order: { center_code: 'ASC' } });
  }

  async getBudgetVariance(orgId: string, period?: string) {
    const budgets = await this.listBudgets(orgId, period);
    return budgets.map((b) => ({
      center_code: b.center_code,
      center_name: b.center_name,
      period_key: b.period_key,
      ...computeVariance(Number(b.actual_amount), Number(b.budget_amount)),
    }));
  }

  async getStats(orgId: string) {
    const pools = await this.poolRepo.find({ where: { organization_id: orgId } });
    const runs = await this.runRepo.find({ where: { organization_id: orgId } });
    const posted = runs.filter((r) => r.status === AllocationRunStatus.POSTED);
    return {
      total_pools: pools.length,
      draft_pools: pools.filter((p) => p.status === CostPoolStatus.DRAFT).length,
      total_runs: runs.length,
      posted_runs: posted.length,
      total_allocated: posted.reduce((sum, r) => sum + Number(r.allocated_amount), 0),
      total_budget_risk: (await this.getBudgetVariance(orgId)).filter((v) => v.band === 'over_budget').length,
    };
  }

  private async getRule(orgId: string, id: string): Promise<CostAllocationRule> {
    requireUuid(id, 'rule_id');
    const rule = await this.ruleRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rule) throw new NotFoundException('Allocation rule not found');
    return rule;
  }

  private resolvePeriodKey(period: string, frequency: PeriodFrequency): string {
    // Accept a pre-built key (YYYY-MM / YYYY-Qn / YYYY) or a date to derive it.
    if (/^\d{4}(-\d{2}|-Q[1-4])?$/.test(period)) return period;
    const date = new Date(period);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('period must be a valid key or date');
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    if (frequency === 'monthly') return `${year}-${String(month).padStart(2, '0')}`;
    if (frequency === 'quarterly') return `${year}-Q${Math.ceil(month / 3)}`;
    return String(year);
  }

  private generateCode(): string {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `CP-${stamp}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }

  private async appendEvent(
    orgId: string,
    poolId: string,
    runId: string,
    action: string,
    userId: string,
    metadata: Record<string, any>,
  ): Promise<void> {
    await this.eventRepo.save(
      this.eventRepo.create({
        organization_id: orgId,
        pool_id: poolId,
        run_id: runId,
        action,
        actor_user_id: userId,
        metadata,
      }),
    );
  }

  private async audit(
    orgId: string,
    userId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, any>,
  ): Promise<void> {
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(name: string, orgId: string, payload: Record<string, any>): void {
    this.eventEmitter.emit(name, { ...payload, organizationId: orgId });
  }
}
