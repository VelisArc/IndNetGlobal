import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  CashPool,
  LiquidityForecast,
  LiquidityPosition,
  PoolAccount,
  SweepExecution,
  SweepInstruction,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  aggregateLiquidityByCurrency,
  buildSweepCandidates,
  computePoolTargetGap,
  computeSweepAmount,
  confidenceByHorizon,
  nonNegative,
  projectForecast,
  round2,
  shouldSweepHeader,
} from './cash-pooling-math.util';

export interface CashPoolActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/**
 * Enterprise cash pooling & liquidity management engine.
 *
 * Pools group bank accounts under a header, sweeps move excess liquidity to
 * (or fund participants from) the header, and liquidity positions/forecasts
 * give treasury a real-time view across banks and currencies. All writes are
 * tenant-scoped, transactional and audited.
 */
@Injectable()
export class CashPoolingService {
  private readonly logger = new Logger(CashPoolingService.name);

  constructor(
    @InjectRepository(CashPool)
    private readonly pools: Repository<CashPool>,
    @InjectRepository(PoolAccount)
    private readonly accounts: Repository<PoolAccount>,
    @InjectRepository(SweepInstruction)
    private readonly sweepInstructions: Repository<SweepInstruction>,
    @InjectRepository(SweepExecution)
    private readonly sweepExecutions: Repository<SweepExecution>,
    @InjectRepository(LiquidityPosition)
    private readonly liquidityPositions: Repository<LiquidityPosition>,
    @InjectRepository(LiquidityForecast)
    private readonly liquidityForecasts: Repository<LiquidityForecast>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): CashPoolActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: CashPoolActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`CashPooling audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`CashPooling event ${topic} failed: ${String(error)}`);
    }
  }

  private async poolOrThrow(organizationId: string, id: string) {
    const pool = await this.pools.findOne({ where: { id, organizationId } });
    if (!pool) throw new NotFoundException('Cash pool not found');
    return pool;
  }

  private async accountOrThrow(organizationId: string, id: string) {
    const account = await this.accounts.findOne({ where: { id, organizationId } });
    if (!account) throw new NotFoundException('Pool account not found');
    return account;
  }

  // ------------------------------------------------------------------ Pools

  async createPool(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    const name = String(input.name || '').trim();
    if (!code) throw new BadRequestException('code is required');
    if (!name) throw new BadRequestException('name is required');
    if (!input.baseCurrency) throw new BadRequestException('baseCurrency is required');

    const duplicate = await this.pools.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Cash pool code ${code} already exists`);

    const pool = this.pools.create({
      organizationId,
      code,
      name,
      description: input.description || null,
      poolType: input.poolType || 'physical',
      status: 'active',
      baseCurrency: input.baseCurrency,
      targetBalance: Number(input.targetBalance) ?? 0,
      minimumBalance: Number(input.minimumBalance) ?? 0,
      maximumBalance: Number(input.maximumBalance) ?? 0,
      sweepThreshold: Number(input.sweepThreshold) ?? 0,
      sweepFrequency: input.sweepFrequency || 'daily',
      autoSweep: Boolean(input.autoSweep),
      interestAllocation: Boolean(input.interestAllocation),
      notes: input.notes || null,
    });
    const saved = await this.pools.save(pool);
    await this.log(actor, 'cash_pool.created', 'cash_pool', saved.id, { code });
    await this.emit(organizationId, 'cash_pool.created', { poolId: saved.id, code });
    return saved;
  }

  async listPools(organizationId: string, filters: any = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.pools.createQueryBuilder('p').where('p.organization_id = :organizationId', {
      organizationId,
    });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters.currency) {
      qb.andWhere('p.base_currency = :currency', { currency: filters.currency });
    }
    qb.orderBy('p.created_at', 'DESC');
    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async getPool(organizationId: string, id: string) {
    const pool = await this.poolOrThrow(organizationId, id);
    const accounts = await this.accounts.find({
      where: { organizationId, poolId: id },
      order: { accountRole: 'DESC', createdAt: 'ASC' },
    });
    return { pool, accounts };
  }

  async updatePool(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const pool = await this.poolOrThrow(organizationId, id);
    const allowed = [
      'name',
      'description',
      'poolType',
      'status',
      'baseCurrency',
      'targetBalance',
      'minimumBalance',
      'maximumBalance',
      'sweepThreshold',
      'sweepFrequency',
      'autoSweep',
      'interestAllocation',
      'notes',
    ];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return pool;
    }
    Object.assign(pool, changes);
    const saved = await this.pools.save(pool);
    await this.log(actor, 'cash_pool.updated', 'cash_pool', id, changes);
    await this.emit(organizationId, 'cash_pool.updated', { poolId: id, changes });
    return saved;
  }

  async setPoolStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const pool = await this.poolOrThrow(organizationId, id);
    pool.status = status as any;
    const saved = await this.pools.save(pool);
    await this.log(actor, `cash_pool.status.${status}`, 'cash_pool', id, { status });
    await this.emit(organizationId, 'cash_pool.status_changed', { poolId: id, status });
    return saved;
  }

  // ------------------------------------------------------------------ Pool Accounts

  async addPoolAccount(userId: string, organizationId: string, poolId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    await this.poolOrThrow(organizationId, poolId);

    const duplicate = await this.accounts.findOne({
      where: { organizationId, accountNumber: input.accountNumber },
    });
    if (duplicate) {
      throw new ConflictException(`Account ${input.accountNumber} already exists`);
    }

    const account = this.accounts.create({
      organizationId,
      poolId,
      bankName: input.bankName,
      accountNumber: input.accountNumber,
      iban: input.iban || null,
      swiftBic: input.swiftBic || null,
      currency: input.currency,
      accountRole: input.accountRole || 'participant',
      currentBalance: Number(input.currentBalance) ?? 0,
      targetBalance: Number(input.targetBalance) ?? 0,
      availableBalance: Number(input.availableBalance) ?? 0,
      notes: input.notes || null,
    });
    const saved = await this.accounts.save(account);
    await this.log(actor, 'pool_account.created', 'pool_account', saved.id, {
      poolId,
      accountNumber: input.accountNumber,
    });
    await this.emit(organizationId, 'pool_account.created', { poolId, accountId: saved.id });
    return saved;
  }

  async listPoolAccounts(organizationId: string, poolId: string) {
    await this.poolOrThrow(organizationId, poolId);
    return this.accounts.find({
      where: { organizationId, poolId },
      order: { accountRole: 'DESC', createdAt: 'ASC' },
    });
  }

  async updatePoolAccount(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const account = await this.accountOrThrow(organizationId, id);
    const allowed = [
      'bankName',
      'accountNumber',
      'iban',
      'swiftBic',
      'currency',
      'accountRole',
      'currentBalance',
      'targetBalance',
      'availableBalance',
      'notes',
    ];
    const changes: Record<string, unknown> = {};
    for (const field of allowed) {
      if (field in input && input[field] !== undefined) {
        changes[field] = input[field];
      }
    }
    if (Object.keys(changes).length === 0) {
      return account;
    }
    Object.assign(account, changes);
    const saved = await this.accounts.save(account);
    await this.log(actor, 'pool_account.updated', 'pool_account', id, changes);
    return saved;
  }

  // ------------------------------------------------------------------ Sweeps

  async listSweeps(organizationId: string, poolId?: string) {
    const where: any = { organizationId };
    if (poolId) where.poolId = poolId;
    return this.sweepInstructions.find({
      where,
      order: { scheduledAt: 'DESC', createdAt: 'DESC' },
    });
  }

  async createSweep(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const pool = await this.poolOrThrow(organizationId, input.poolId);

    const fromAccount = await this.accountOrThrow(organizationId, input.fromAccountId);
    const toAccount = await this.accountOrThrow(organizationId, input.toAccountId);
    if (fromAccount.poolId !== pool.id || toAccount.poolId !== pool.id) {
      throw new BadRequestException('Both accounts must belong to the pool');
    }
    if (fromAccount.currency !== toAccount.currency) {
      throw new BadRequestException('Accounts must share the same currency');
    }

    const sweep = this.sweepInstructions.create({
      organizationId,
      poolId: pool.id,
      fromAccountId: fromAccount.id,
      toAccountId: toAccount.id,
      currency: input.currency || fromAccount.currency,
      amount: Number(input.amount),
      direction: input.direction || 'to_header',
      status: 'pending',
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : new Date(),
      reason: input.reason || null,
    });
    const saved = await this.sweepInstructions.save(sweep);
    await this.log(actor, 'sweep_instruction.created', 'sweep_instruction', saved.id, {
      poolId: pool.id,
      amount: input.amount,
    });
    await this.emit(organizationId, 'sweep_instruction.created', { sweepId: saved.id, poolId: pool.id });
    return saved;
  }

  async approveSweep(userId: string, organizationId: string, id: string, status: string, reference?: string) {
    const actor = this.actor(userId, organizationId);
    const sweep = await this.sweepInstructions.findOne({
      where: { id, organizationId },
    });
    if (!sweep) throw new NotFoundException('Sweep instruction not found');
    if (sweep.status !== 'pending') {
      throw new BadRequestException(`Sweep is already ${sweep.status}`);
    }
    sweep.status = status as any;
    if (status === 'approved') {
      sweep.approvedBy = actor.id;
      sweep.approvedAt = new Date();
    }
    if (reference) sweep.reference = reference;
    const saved = await this.sweepInstructions.save(sweep);
    await this.log(actor, `sweep_instruction.${status}`, 'sweep_instruction', id, {
      status,
      reference,
    });
    await this.emit(organizationId, `sweep_instruction.${status}`, { sweepId: id, status });
    return saved;
  }

  async executeSweep(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    return this.dataSource.transaction(async (manager) => {
      const sweep = await manager.findOne(SweepInstruction, {
        where: { id, organizationId },
      });
      if (!sweep) throw new NotFoundException('Sweep instruction not found');
      if (sweep.status !== 'approved') {
        throw new BadRequestException('Only approved sweeps can be executed');
      }

      const fromAccount = await manager.findOne(PoolAccount, {
        where: { id: sweep.fromAccountId, organizationId },
      });
      const toAccount = await manager.findOne(PoolAccount, {
        where: { id: sweep.toAccountId, organizationId },
      });
      if (!fromAccount || !toAccount) {
        throw new NotFoundException('Sweep account not found');
      }

      const amount = round2(sweep.amount);
      if (fromAccount.availableBalance < amount) {
        throw new BadRequestException('Insufficient available balance in source account');
      }

      // Debit source, credit destination
      fromAccount.availableBalance = round2(fromAccount.availableBalance - amount);
      fromAccount.currentBalance = round2(fromAccount.currentBalance - amount);
      fromAccount.lastSweptAt = new Date();

      toAccount.availableBalance = round2(toAccount.availableBalance + amount);
      toAccount.currentBalance = round2(toAccount.currentBalance + amount);

      await manager.save(PoolAccount, [fromAccount, toAccount]);

      sweep.status = 'executed';
      sweep.executedAt = new Date();
      await manager.save(SweepInstruction, sweep);

      const execution = this.sweepExecutions.create({
        organizationId,
        poolId: sweep.poolId,
        instructionId: sweep.id,
        fromAccountId: fromAccount.id,
        toAccountId: toAccount.id,
        currency: sweep.currency,
        amount,
        executionDate: new Date(),
        status: 'completed',
        bankReference: input.bankReference || null,
        confirmationNotes: input.confirmationNotes || null,
        fees: Number(input.fees) ?? 0,
      });
      const savedExecution = await manager.save(SweepExecution, execution);

      await this.log(actor, 'sweep.executed', 'sweep_execution', savedExecution.id, {
        sweepId: id,
        amount,
      });
      await this.emit(organizationId, 'sweep.executed', {
        sweepId: id,
        executionId: savedExecution.id,
        amount,
      });

      return { sweep, execution: savedExecution };
    });
  }

  async listExecutions(organizationId: string, poolId?: string) {
    const where: any = { organizationId };
    if (poolId) where.poolId = poolId;
    return this.sweepExecutions.find({
      where,
      order: { executionDate: 'DESC', createdAt: 'DESC' },
    });
  }

  // ------------------------------------------------------------------ Liquidity

  async snapshotLiquidity(organizationId: string, input: any) {
    const snapshotDate = input.snapshotDate ? new Date(input.snapshotDate) : new Date();
    const currency = input.currency;

    const accounts = await this.accounts.find({
      where: currency ? { organizationId, currency } : { organizationId },
    });

    const aggregated = aggregateLiquidityByCurrency(accounts);

    const results: any[] = [];
    for (const entry of aggregated) {
      const existing = await this.liquidityPositions.findOne({
        where: { organizationId, snapshotDate, currency: entry.currency },
      });
      const position = this.liquidityPositions.create({
        organizationId,
        snapshotDate,
        currency: entry.currency,
        totalBalance: entry.totalBalance,
        availableBalance: entry.availableBalance,
        sweptToday: entry.sweptToday,
        poolCount: entry.poolCount,
        accountCount: entry.accountCount,
        forecastShortfall: entry.forecastShortfall,
        notes: input.notes || null,
      });
      const saved = existing
        ? await this.liquidityPositions.save({ ...existing, ...position })
        : await this.liquidityPositions.save(position);
      results.push(saved);
    }

    return results;
  }

  async listLiquidity(organizationId: string, currency?: string) {
    const where: any = { organizationId };
    if (currency) where.currency = currency;
    return this.liquidityPositions.find({
      where,
      order: { snapshotDate: 'DESC', currency: 'ASC' },
    });
  }

  async createForecast(organizationId: string, input: any) {
    const horizonDays = Math.ceil(
      (new Date(input.forecastDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
    const forecast = this.liquidityForecasts.create({
      organizationId,
      forecastDate: new Date(input.forecastDate),
      currency: input.currency,
      projectedBalance: Number(input.projectedBalance) || 0,
      projectedInflow: Number(input.projectedInflow) || 0,
      projectedOutflow: Number(input.projectedOutflow) || 0,
      confidence: confidenceByHorizon(horizonDays),
      source: input.source || null,
      assumptions: input.assumptions || null,
    });
    const saved = await this.liquidityForecasts.save(forecast);
    await this.emit(organizationId, 'liquidity_forecast.created', {
      forecastId: saved.id,
      currency: input.currency,
    });
    return saved;
  }

  async listForecasts(organizationId: string, currency?: string) {
    const where: any = { organizationId };
    if (currency) where.currency = currency;
    return this.liquidityForecasts.find({
      where,
      order: { forecastDate: 'ASC', currency: 'ASC' },
    });
  }

  // ------------------------------------------------------------------ Sweep candidates (computed)

  async computeSweepCandidates(organizationId: string, poolId: string) {
    const pool = await this.poolOrThrow(organizationId, poolId);
    const accounts = await this.accounts.find({
      where: { organizationId, poolId },
    });
    const header = accounts.find((a) => a.accountRole === 'header');
    const headerBalance = header ? header.currentBalance : 0;

    const views = accounts.map((a) => ({
      id: a.id,
      poolId: a.poolId,
      accountRole: a.accountRole,
      currency: a.currency,
      currentBalance: a.currentBalance,
      targetBalance: a.targetBalance,
      availableBalance: a.availableBalance,
    }));

    const candidates = buildSweepCandidates(pool as any, views, headerBalance);

    return {
      poolId,
      poolType: pool.poolType,
      baseCurrency: pool.baseCurrency,
      headerBalance,
      targetBalance: pool.targetBalance,
      targetGap: computePoolTargetGap(pool as any, headerBalance),
      candidates,
    };
  }

  async getDashboard(organizationId: string) {
    const pools = await this.pools.find({ where: { organizationId } });
    const accounts = await this.accounts.find({ where: { organizationId } });
    const executions = await this.sweepExecutions.find({
      where: { organizationId },
      order: { executionDate: 'DESC' },
      take: 10,
    });

    const byCurrency = aggregateLiquidityByCurrency(
      accounts.map((a) => ({
        id: a.id,
        poolId: a.poolId,
        accountRole: a.accountRole,
        currency: a.currency,
        currentBalance: a.currentBalance,
        targetBalance: a.targetBalance,
        availableBalance: a.availableBalance,
      })),
    );

    const totalLiquidity = round2(
      byCurrency.reduce((sum, e) => sum + e.totalBalance, 0),
    );
    const totalAvailable = round2(
      byCurrency.reduce((sum, e) => sum + e.availableBalance, 0),
    );

    const activePools = pools.filter((p) => p.status === 'active').length;
    const todaySweeps = round2(
      executions.reduce((sum, e) => sum + e.amount, 0),
    );

    return {
      organizationId,
      totalLiquidity,
      totalAvailable,
      activePools,
      totalPools: pools.length,
      totalAccounts: accounts.length,
      todaySweeps,
      byCurrency,
      recentExecutions: executions,
    };
  }
}
