import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import {
  CostJob,
  CostJobEntry,
  CostJobEvent,
  CostJobMilestone,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  actualCost,
  costBasedPercentComplete,
  evmSummary,
  plannedValue,
  round2,
} from './job-costing-math.util';

export interface JobCostingActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Job costing, actual cost capture, milestones and earned-value management. */
@Injectable()
export class JobCostingService {
  private readonly logger = new Logger(JobCostingService.name);

  constructor(
    @InjectRepository(CostJob)
    private readonly jobs: Repository<CostJob>,
    @InjectRepository(CostJobEntry)
    private readonly entries: Repository<CostJobEntry>,
    @InjectRepository(CostJobMilestone)
    private readonly milestones: Repository<CostJobMilestone>,
    @InjectRepository(CostJobEvent)
    private readonly events: Repository<CostJobEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): JobCostingActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: JobCostingActor,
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
      this.logger.warn(`Job costing audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`Job costing event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    jobId: string,
    action: string,
    detail?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        jobId,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async jobOrThrow(organizationId: string, id: string) {
    const job = await this.jobs.findOne({ where: { id, organizationId } });
    if (!job) throw new NotFoundException('Job not found');
    return job;
  }

  private assertPeriod(period: string): void {
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(String(period))) {
      throw new BadRequestException('period must be YYYY-MM');
    }
  }

  private async evmFor(organizationId: string, job: CostJob) {
    const [entries, milestones] = await Promise.all([
      this.entries.find({ where: { organizationId, jobId: job.id } }),
      this.milestones.find({ where: { organizationId, jobId: job.id } }),
    ]);
    return evmSummary({
      budgetAtCompletion: Number(job.budgetAtCompletion),
      percentComplete: Number(job.percentComplete),
      actualCost: actualCost(entries.map((row) => Number(row.amount))),
      plannedValue: plannedValue(
        milestones.map((row) => ({
          planned_value: Number(row.plannedValue),
          achieved: row.achieved,
        })),
      ),
    });
  }

  async createJob(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const bac = Number(input.budget_at_completion);
    if (!Number.isFinite(bac) || bac < 0) {
      throw new BadRequestException('budget_at_completion must be zero or positive');
    }
    const duplicate = await this.jobs.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Job code ${code} already exists`);
    const job = this.jobs.create({
      organizationId,
      code,
      name,
      customer: input.customer || null,
      budgetAtCompletion: round2(bac),
      contractValue: round2(Number(input.contract_value) || 0),
      percentComplete: 0,
      startDate: input.start_date || null,
      dueDate: input.due_date || null,
      currency: String(input.currency || 'INR').toUpperCase(),
      status: 'planned',
      notes: input.notes || null,
    });
    const saved = await this.jobs.save(job);
    await this.event(organizationId, actor.id, saved.id, 'created', code);
    await this.log(actor, 'job_costing.job.created', 'cost_job', saved.id, { code });
    return saved;
  }

  async listJobs(
    organizationId: string,
    filters: { status?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 20));
    const qb = this.jobs
      .createQueryBuilder('j')
      .where('j.organization_id = :organizationId', { organizationId });
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('j.status = :status', { status: filters.status });
    }
    const [items, total] = await qb
      .orderBy('j.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async getJob(organizationId: string, id: string) {
    const job = await this.jobOrThrow(organizationId, id);
    const [entries, milestones, events] = await Promise.all([
      this.entries.find({
        where: { organizationId, jobId: id },
        order: { period: 'ASC' },
      }),
      this.milestones.find({
        where: { organizationId, jobId: id },
        order: { planned_pct: 'ASC' },
      }),
      this.events.find({
        where: { organizationId, jobId: id },
        order: { createdAt: 'DESC' },
      }),
    ]);
    const evm = await this.evmFor(organizationId, job);
    const byType: Record<string, number> = {};
    const byPeriod: Record<string, number> = {};
    for (const row of entries) {
      byType[row.cost_type] = round2((byType[row.cost_type] || 0) + Number(row.amount));
      byPeriod[row.period] = round2((byPeriod[row.period] || 0) + Number(row.amount));
    }
    return { ...job, entries, milestones, events, evm, cost_by_type: byType, cost_by_period: byPeriod };
  }

  async updateProgress(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const job = await this.jobOrThrow(organizationId, id);
    if (job.status === 'completed' || job.status === 'cancelled') {
      throw new BadRequestException('A completed or cancelled job cannot change progress');
    }
    const pct = Number(input.percent_complete);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      throw new BadRequestException('percent_complete must be between 0 and 100');
    }
    job.percentComplete = round2(pct);
    if (pct >= 100) {
      job.status = 'completed';
    } else if (job.status === 'planned' && pct > 0) {
      job.status = 'in_progress';
    }
    const saved = await this.jobs.save(job);
    await this.event(organizationId, actor.id, id, 'progress_updated', `${pct}%`);
    await this.log(actor, 'job_costing.job.progress', 'cost_job', id, { percent_complete: pct });
    await this.emit(organizationId, 'job_costing.job.progress', { job_id: id, percent_complete: pct });
    return this.getJob(organizationId, id);
  }

  async addEntry(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const job = await this.jobOrThrow(organizationId, id);
    if (job.status === 'cancelled') {
      throw new BadRequestException('Cannot add cost to a cancelled job');
    }
    this.assertPeriod(input.period);
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('amount must be positive');
    }
    const row = this.entries.create({
      organizationId,
      jobId: id,
      period: String(input.period),
      cost_type: input.cost_type as any,
      amount: round2(amount),
      reference: input.reference || null,
    });
    const saved = await this.entries.save(row);
    await this.event(organizationId, actor.id, id, 'cost_added', `${saved.cost_type} ${saved.amount}`);
    await this.log(actor, 'job_costing.entry.added', 'cost_job_entry', saved.id, {
      job_id: id,
      amount: saved.amount,
    });
    return saved;
  }

  async addMilestone(userId: string, organizationId: string, id: string, input: any) {
    const actor = this.actor(userId, organizationId);
    await this.jobOrThrow(organizationId, id);
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const plannedValue = Number(input.planned_value);
    if (!Number.isFinite(plannedValue) || plannedValue < 0) {
      throw new BadRequestException('planned_value must be zero or positive');
    }
    const row = this.milestones.create({
      organizationId,
      jobId: id,
      name,
      plannedValue: round2(plannedValue),
      plannedPct: round2(Number(input.planned_pct) || 0),
      achieved: false,
    });
    const saved = await this.milestones.save(row);
    await this.event(organizationId, actor.id, id, 'milestone_added', name);
    await this.log(actor, 'job_costing.milestone.added', 'cost_job_milestone', saved.id, { job_id: id });
    return saved;
  }

  async achieveMilestone(userId: string, organizationId: string, milestoneId: string) {
    const actor = this.actor(userId, organizationId);
    const row = await this.milestones.findOne({
      where: { id: milestoneId, organizationId },
    });
    if (!row) throw new NotFoundException('Milestone not found');
    if (row.achieved) throw new BadRequestException('Milestone is already achieved');
    row.achieved = true;
    const saved = await this.milestones.save(row);
    await this.event(organizationId, actor.id, row.jobId, 'milestone_achieved', row.name);
    await this.log(actor, 'job_costing.milestone.achieved', 'cost_job_milestone', milestoneId);
    return saved;
  }

  async setStatus(userId: string, organizationId: string, id: string, status: string) {
    const actor = this.actor(userId, organizationId);
    const allowed = ['planned', 'in_progress', 'on_hold', 'completed', 'cancelled'];
    if (!allowed.includes(status)) {
      throw new BadRequestException(`status must be one of ${allowed.join(', ')}`);
    }
    const job = await this.jobOrThrow(organizationId, id);
    job.status = status as any;
    const saved = await this.jobs.save(job);
    await this.event(organizationId, actor.id, id, 'status_changed', status);
    await this.log(actor, 'job_costing.job.status', 'cost_job', id, { status });
    await this.emit(organizationId, 'job_costing.job.status', { job_id: id, status });
    return saved;
  }

  async getDashboard(organizationId: string) {
    const jobs = await this.jobs.find({ where: { organizationId } });
    const entries = await this.entries.find({ where: { organizationId } });
    const totalBudget = jobs.reduce((sum, job) => sum + Number(job.budgetAtCompletion), 0);
    const totalActual = entries.reduce((sum, row) => sum + Number(row.amount), 0);
    const totalContract = jobs.reduce((sum, job) => sum + Number(job.contractValue), 0);
    const atRisk = jobs.filter((job) => {
      const pct = Number(job.percentComplete);
      const costPct = costBasedPercentComplete(
        Number(job.budgetAtCompletion),
        entries
          .filter((row) => row.jobId === job.id)
          .reduce((sum, row) => sum + Number(row.amount), 0),
      );
      return pct > 0 && costPct - pct > 10;
    });
    return {
      jobs: {
        total: jobs.length,
        planned: jobs.filter((job) => job.status === 'planned').length,
        in_progress: jobs.filter((job) => job.status === 'in_progress').length,
        on_hold: jobs.filter((job) => job.status === 'on_hold').length,
        completed: jobs.filter((job) => job.status === 'completed').length,
        cancelled: jobs.filter((job) => job.status === 'cancelled').length,
      },
      total_budget: round2(totalBudget),
      total_actual_cost: round2(totalActual),
      total_contract_value: round2(totalContract),
      budget_variance: round2(totalBudget - totalActual),
      at_risk_jobs: atRisk.length,
    };
  }

  async listEvents(organizationId: string, jobId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (jobId) qb.andWhere('e.job_id = :jobId', { jobId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportJobCsv(organizationId: string, id: string) {
    const job = await this.jobOrThrow(organizationId, id);
    const rows = await this.entries.find({
      where: { organizationId, jobId: id },
      order: { period: 'ASC' },
    });
    const lines = [
      ['Period', 'Cost type', 'Amount', 'Reference'],
      ...rows.map((row) => [row.period, row.cost_type, Number(row.amount), row.reference || '']),
    ];
    return {
      filename: `job-cost-${job.code}.csv`,
      mime_type: 'text/csv',
      content: lines.map((line) => line.join(',')).join('\n'),
    };
  }
}