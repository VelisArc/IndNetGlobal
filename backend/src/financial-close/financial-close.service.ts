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
  ClosePeriod,
  CloseTask,
  CloseSignoff,
  CloseLock,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CreateClosePeriodDto,
  CreateCloseTaskDto,
  CompleteCloseTaskDto,
  CloseSignoffDto,
  CloseLockDto,
} from './dto';

export interface CloseActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Financial period close: close calendar, task checklist, sign-offs and module locks. */
@Injectable()
export class FinancialCloseService {
  private readonly logger = new Logger(FinancialCloseService.name);

  constructor(
    @InjectRepository(ClosePeriod)
    private readonly periods: Repository<ClosePeriod>,
    @InjectRepository(CloseTask)
    private readonly tasks: Repository<CloseTask>,
    @InjectRepository(CloseSignoff)
    private readonly signoffs: Repository<CloseSignoff>,
    @InjectRepository(CloseLock)
    private readonly locks: Repository<CloseLock>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): CloseActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: CloseActor,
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
      this.logger.warn(`Close audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Close event ${topic} failed: ${String(error)}`);
    }
  }

  private async periodOrThrow(organizationId: string, id: string) {
    const period = await this.periods.findOne({ where: { id, organizationId } });
    if (!period) throw new NotFoundException('Close period not found');
    return period;
  }

  async createPeriod(userId: string, organizationId: string, input: CreateClosePeriodDto) {
    const actor = this.actor(userId, organizationId);
    const start = new Date(input.startDate).getTime();
    const end = new Date(input.endDate).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new BadRequestException('end_date must be after start_date');
    }
    const periodKey = input.period.trim();
    if (!/^\d{4}-\d{2}$/.test(periodKey)) {
      throw new BadRequestException('period must be in YYYY-MM format');
    }
    const duplicate = await this.periods.findOne({ where: { organizationId, period: periodKey } });
    if (duplicate) throw new ConflictException(`Close period ${periodKey} already exists`);
    const period = this.periods.create({
      organizationId,
      fiscalYear: input.fiscalYear,
      period: periodKey,
      startDate: input.startDate,
      endDate: input.endDate,
      status: input.status || 'open',
    });
    const saved = await this.periods.save(period);
    await this.log(actor, 'period.created', 'close_period', saved.id, { period: periodKey });
    await this.emit(organizationId, 'period.created', { period_id: saved.id, period: periodKey });
    return saved;
  }

  async listPeriods(organizationId: string, filters: { status?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.periods
      .createQueryBuilder('p')
      .where('p.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('p.period', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getPeriod(organizationId: string, id: string) {
    const period = await this.periodOrThrow(organizationId, id);
    const [tasks, signoffs, locks] = await Promise.all([
      this.tasks.find({ where: { organizationId, periodId: id }, order: { category: 'ASC', name: 'ASC' } }),
      this.signoffs.find({ where: { organizationId, periodId: id } }),
      this.locks.find({ where: { organizationId, periodId: id } }),
    ]);
    return { ...period, tasks, signoffs, locks };
  }

  async closePeriod(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const period = await this.periodOrThrow(organizationId, id);
    if (period.status === 'closed' || period.status === 'locked') {
      throw new BadRequestException(`Period is already ${period.status}`);
    }
    if (period.status === 'closing') {
      throw new BadRequestException('Period is already being closed');
    }

    await this.dataSource.transaction(async (manager) => {
      const unfinished = await manager.count(CloseTask, {
        where: { organizationId, periodId: id, status: In(['pending', 'in_progress', 'blocked']) },
      });
      if (unfinished > 0) {
        throw new BadRequestException(`${unfinished} close task(s) still not done`);
      }
      period.status = 'closed';
      period.closedAt = new Date();
      period.closedBy = actor.id;
      await manager.save(ClosePeriod, period);

      await manager.save(
        this.signoffs.create({
          organizationId,
          periodId: id,
          role: 'system',
          signedBy: actor.id,
          signedAt: new Date(),
          notes: 'Auto sign-off on close',
        }),
      );
    });

    await this.log(actor, 'period.closed', 'close_period', id, { period: period.period });
    await this.emit(organizationId, 'period.closed', { period_id: id, period: period.period });
    return this.getPeriod(organizationId, id);
  }

  async reopenPeriod(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const period = await this.periodOrThrow(organizationId, id);
    if (period.status !== 'closed' && period.status !== 'locked') {
      throw new BadRequestException('Only a closed or locked period can be reopened');
    }
    period.status = 'open';
    period.closedAt = null;
    period.closedBy = null;
    const saved = await this.periods.save(period);
    await this.log(actor, 'period.reopened', 'close_period', id, { period: period.period });
    await this.emit(organizationId, 'period.reopened', { period_id: id, period: period.period });
    return saved;
  }

  async createTask(userId: string, organizationId: string, periodId: string, input: CreateCloseTaskDto) {
    const actor = this.actor(userId, organizationId);
    await this.periodOrThrow(organizationId, periodId);
    const task = this.tasks.create({
      organizationId,
      periodId,
      name: String(input.name || '').trim(),
      category: String(input.category || 'gl').trim(),
      status: input.status || 'pending',
      assigneeId: input.assigneeId ?? null,
      dueDate: input.dueDate ?? null,
      evidence: input.evidence ?? null,
    });
    if (!task.name) throw new BadRequestException('name is required');
    const saved = await this.tasks.save(task);
    await this.log(actor, 'task.created', 'close_task', saved.id, { period_id: periodId });
    return saved;
  }

  async listTasks(organizationId: string, periodId: string) {
    return this.tasks.find({
      where: { organizationId, periodId },
      order: { category: 'ASC', name: 'ASC' },
    });
  }

  async completeTask(userId: string, organizationId: string, periodId: string, taskId: string, input: CompleteCloseTaskDto) {
    const actor = this.actor(userId, organizationId);
    const task = await this.tasks.findOne({ where: { id: taskId, organizationId, periodId } });
    if (!task) throw new NotFoundException('Close task not found');
    task.status = input.status || 'done';
    task.evidence = input.evidence ?? null;
    if (task.status === 'done') task.completedAt = new Date();
    const saved = await this.tasks.save(task);
    await this.log(actor, 'task.updated', 'close_task', taskId, { period_id: periodId, status: task.status });
    return saved;
  }

  async signoff(userId: string, organizationId: string, periodId: string, input: CloseSignoffDto) {
    const actor = this.actor(userId, organizationId);
    await this.periodOrThrow(organizationId, periodId);
    const existing = await this.signoffs.findOne({
      where: { organizationId, periodId, role: input.role },
    });
    if (existing) throw new ConflictException(`${input.role} has already signed off`);
    const signoff = this.signoffs.create({
      organizationId,
      periodId,
      role: input.role,
      signedBy: actor.id,
      signedAt: new Date(),
      notes: input.notes ?? null,
    });
    const saved = await this.signoffs.save(signoff);
    await this.log(actor, 'signoff.created', 'close_signoff', saved.id, { period_id: periodId, role: input.role });
    await this.emit(organizationId, 'signoff.created', { period_id: periodId, role: input.role });
    return saved;
  }

  async listSignoffs(organizationId: string, periodId: string) {
    return this.signoffs.find({ where: { organizationId, periodId }, order: { signedAt: 'DESC' } });
  }

  async setLock(userId: string, organizationId: string, periodId: string, input: CloseLockDto) {
    const actor = this.actor(userId, organizationId);
    await this.periodOrThrow(organizationId, periodId);
    let lock = await this.locks.findOne({ where: { organizationId, periodId, module: input.module } });
    const locked = input.locked ?? true;
    if (lock) {
      lock.locked = locked;
      lock.lockedBy = locked ? actor.id : null;
      lock.lockedAt = locked ? new Date() : null;
      const saved = await this.locks.save(lock);
      await this.log(actor, 'lock.updated', 'close_lock', saved.id, { period_id: periodId, module: input.module, locked });
      return saved;
    }
    const created = this.locks.create({
      organizationId,
      periodId,
      module: input.module,
      locked,
      lockedBy: locked ? actor.id : null,
      lockedAt: locked ? new Date() : null,
    });
    const saved = await this.locks.save(created);
    await this.log(actor, 'lock.created', 'close_lock', saved.id, { period_id: periodId, module: input.module, locked });
    return saved;
  }

  async listLocks(organizationId: string, periodId: string) {
    return this.locks.find({ where: { organizationId, periodId }, order: { module: 'ASC' } });
  }

  async getChecklist(organizationId: string, periodId: string) {
    const period = await this.periodOrThrow(organizationId, periodId);
    const [tasks, signoffs, locks] = await Promise.all([
      this.tasks.find({ where: { organizationId, periodId } }),
      this.signoffs.find({ where: { organizationId, periodId } }),
      this.locks.find({ where: { organizationId, periodId } }),
    ]);
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    return {
      period,
      taskCompletion: total ? Math.round((done / total) * 100) : 0,
      totalTasks: total,
      doneTasks: done,
      pendingTasks: tasks.filter((t) => t.status !== 'done').length,
      signoffs,
      signedRoles: signoffs.map((s) => s.role),
      locks,
      readyToClose: done === total && total > 0,
    };
  }

  async getDashboard(organizationId: string) {
    const [periods, tasks, signoffs] = await Promise.all([
      this.periods.find({ where: { organizationId } }),
      this.tasks.find({ where: { organizationId } }),
      this.signoffs.find({ where: { organizationId } }),
    ]);
    const openPeriod = periods.find((p) => p.status === 'open');
    return {
      periods: {
        total: periods.length,
        open: periods.filter((p) => p.status === 'open').length,
        closing: periods.filter((p) => p.status === 'closing').length,
        closed: periods.filter((p) => p.status === 'closed').length,
        locked: periods.filter((p) => p.status === 'locked').length,
      },
      tasks: {
        total: tasks.length,
        done: tasks.filter((t) => t.status === 'done').length,
        pending: tasks.filter((t) => t.status !== 'done').length,
      },
      signoffs: signoffs.length,
      currentPeriod: openPeriod ? { id: openPeriod.id, period: openPeriod.period, status: openPeriod.status } : null,
    };
  }
}
