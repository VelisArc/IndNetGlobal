import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { OperationTask, OperationTaskEvent } from './entities/operation-task.entity';
import { OperationSchedule, OperationScheduleEvent } from './entities/operation-schedule.entity';
import { CreateScheduleDto, ScheduleDto, UpdateScheduleDto } from './schedule.dto';
import { dueScheduleWindow } from './schedule-calendar';

type Actor = { id: string; organization_id: string; role: string };
const MANAGERS = new Set(['owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager']);

@Injectable()
export class OperationScheduleService {
  constructor(private readonly db: DataSource) {}

  private authorize(actor: Actor) {
    if (!actor?.id || !actor.organization_id || !MANAGERS.has(actor.role)) {
      throw new ForbiddenException('Workspace operations manager required');
    }
  }

  private async lockWorkspace(manager: EntityManager, org: string) {
    const query = manager.getRepository(Organization).createQueryBuilder('org').where('org.id = :org', { org });
    if (this.db.options.type === 'postgres') query.setLock('pessimistic_write');
    const workspace = await query.getOne();
    if (!workspace?.is_active) throw new NotFoundException('Active workspace not found');
  }

  private async validateMember(manager: EntityManager, org: string, id: string, requireManager = false) {
    if (!id) return false;
    const user = await manager.getRepository(User).findOne({ where: { id, organization_id: org, status: 'active' } });
    return !!user && (!requireManager || MANAGERS.has(user.role));
  }

  private normalize(dto: ScheduleDto) {
    const due = new Date(dto.next_due_at);
    if (!Number.isFinite(due.getTime()) || due.getUTCFullYear() < 2000 || due.getUTCFullYear() > 9998) {
      throw new BadRequestException('Schedule date must be between 2000 and 9998');
    }
    return { title: dto.title.trim(), description: dto.description.trim(), priority: dto.priority,
      assignee_id: dto.assignee_id || null, frequency: dto.frequency, next_due_at: due,
      checklist: dto.checklist.map(item => item.trim()) };
  }

  private async event(manager: EntityManager, schedule: OperationSchedule, kind: string,
    actorId: string | null, details: Record<string, unknown> | null) {
    await manager.getRepository(OperationScheduleEvent).save({ organization_id: schedule.organization_id,
      schedule_id: schedule.id, actor_id: actorId, kind, details });
  }

  private publicSchedule(schedule: OperationSchedule) {
    const { request_hash, ...result } = schedule;
    return result;
  }

  async list(actor: Actor, page = 1) {
    this.authorize(actor);
    const [items, total] = await this.db.getRepository(OperationSchedule).findAndCount({
      where: { organization_id: actor.organization_id }, order: { created_at: 'DESC', id: 'DESC' },
      take: 50, skip: (page - 1) * 50,
    });
    return { items, total, page };
  }

  async history(actor: Actor, id: string, page = 1) {
    this.authorize(actor);
    const schedule = await this.db.getRepository(OperationSchedule).findOneBy({ id, organization_id: actor.organization_id });
    if (!schedule) throw new NotFoundException('Schedule not found');
    const [items, total] = await this.db.getRepository(OperationScheduleEvent).findAndCount({
      where: { schedule_id: id, organization_id: actor.organization_id },
      order: { created_at: 'DESC', id: 'DESC' }, take: 50, skip: (page - 1) * 50,
    });
    return { items, total, page };
  }

  async create(actor: Actor, dto: CreateScheduleDto) {
    this.authorize(actor);
    const data = this.normalize(dto);
    const hash = createHash('sha256').update(JSON.stringify({ actor: actor.id, ...data })).digest('hex');
    return this.db.transaction(async manager => {
      await this.lockWorkspace(manager, actor.organization_id);
      if (!await this.validateMember(manager, actor.organization_id, actor.id, true)) throw new ForbiddenException('Active manager required');
      const repo = manager.getRepository(OperationSchedule);
      const existing = await repo.createQueryBuilder('s').addSelect('s.request_hash')
        .where('s.organization_id = :org AND s.client_request_id = :request', { org: actor.organization_id, request: dto.client_request_id }).getOne();
      if (existing) {
        if (existing.request_hash !== hash) throw new ConflictException('Request ID was used for another schedule');
        return this.publicSchedule(existing);
      }
      if (data.assignee_id && !await this.validateMember(manager, actor.organization_id, data.assignee_id)) {
        throw new BadRequestException('Assignee must be an active workspace member');
      }
      const schedule = await repo.save(repo.create({ ...data, organization_id: actor.organization_id,
        creator_id: actor.id, owner_id: actor.id, client_request_id: dto.client_request_id, request_hash: hash,
        anchor_day: data.next_due_at.getUTCDate(), enabled: true }));
      await this.event(manager, schedule, 'created', actor.id, { ...data, owner_id: actor.id });
      return this.publicSchedule(schedule);
    });
  }

  async update(actor: Actor, id: string, dto: UpdateScheduleDto) {
    this.authorize(actor);
    const data = this.normalize(dto);
    return this.db.transaction(async manager => {
      await this.lockWorkspace(manager, actor.organization_id);
      if (!await this.validateMember(manager, actor.organization_id, actor.id, true)) throw new ForbiddenException('Active manager required');
      const repo = manager.getRepository(OperationSchedule);
      const schedule = await repo.findOneBy({ id, organization_id: actor.organization_id });
      if (!schedule) throw new NotFoundException('Schedule not found');
      if (schedule.version !== dto.version) throw new ConflictException('Schedule changed. Refresh before saving.');
      if (data.assignee_id && !await this.validateMember(manager, actor.organization_id, data.assignee_id)) {
        throw new BadRequestException('Assignee must be an active workspace member');
      }
      if (schedule.last_generated_at && data.next_due_at <= new Date(schedule.last_generated_at)) {
        throw new BadRequestException('Next occurrence must follow the last generated occurrence');
      }
      const anchor = schedule.next_due_at.getTime() === data.next_due_at.getTime() && schedule.frequency === data.frequency
        ? schedule.anchor_day : data.next_due_at.getUTCDate();
      const changes: Record<string, unknown> = {};
      for (const [key, value] of Object.entries({ ...data, enabled: dto.enabled, owner_id: actor.id })) {
        const previous = (schedule as any)[key];
        if (JSON.stringify(previous) !== JSON.stringify(value)) changes[key] = { before: previous, after: value };
      }
      Object.assign(schedule, data, { anchor_day: anchor, enabled: dto.enabled, owner_id: actor.id,
        version: schedule.version + 1, retry_after: null, failure_count: 0, last_error: null });
      const saved = await repo.save(schedule);
      await this.event(manager, saved, 'updated', actor.id, changes);
      return this.publicSchedule(saved);
    });
  }

  /** Generate at most one occurrence per schedule, atomically with its cursor and notification. */
  async generate(id: string, org: string, now: Date): Promise<boolean> {
    return this.db.transaction(async manager => {
      await this.lockWorkspace(manager, org);
      const repo = manager.getRepository(OperationSchedule);
      const schedule = await repo.findOneBy({ id, organization_id: org });
      if (!schedule?.enabled || (schedule.retry_after && schedule.retry_after > now)) return false;
      const window = dueScheduleWindow(new Date(schedule.next_due_at), schedule.frequency, schedule.anchor_day, now);
      if (!window) return false;
      const ownerActive = await this.validateMember(manager, org, schedule.owner_id, true);
      const assigneeActive = !schedule.assignee_id || await this.validateMember(manager, org, schedule.assignee_id);
      if (!ownerActive || !assigneeActive) {
        schedule.enabled = false;
        schedule.last_error = !ownerActive ? 'owner_inactive' : 'assignee_inactive';
        schedule.version++;
        await repo.save(schedule);
        await this.event(manager, schedule, 'paused', null, { reason: schedule.last_error });
        return false;
      }
      const source = `schedule:${schedule.id}:${window.scheduled.toISOString()}`;
      const tasks = manager.getRepository(OperationTask);
      let task = await tasks.findOneBy({ organization_id: org, source_key: source });
      if (!task) {
        task = await tasks.save(tasks.create({ organization_id: org, creator_id: schedule.owner_id,
          title: schedule.title, description: schedule.description, priority: schedule.priority,
          assignee_id: schedule.assignee_id, due_at: window.scheduled, source_key: source,
          checklist: schedule.checklist.map(text => ({ id: randomUUID(), text, done: false })) }));
        await manager.getRepository(OperationTaskEvent).save({ organization_id: org, task_id: task.id,
          actor_id: schedule.owner_id, actor_name: 'Recurring schedule', kind: 'created',
          message: 'Created by recurring schedule', changes: { schedule_id: schedule.id, scheduled_for: window.scheduled } });
        if (schedule.assignee_id) await manager.getRepository(Notification).save({ user_id: schedule.assignee_id,
          type: 'operations_task_assigned', title: 'Recurring operations task', body: task.title,
          priority: task.priority === 'critical' ? 'high' : 'normal',
          action_data: { action: `/workspace/operations?task=${task.id}`, task_id: task.id } });
      }
      schedule.last_generated_at = window.scheduled;
      schedule.next_due_at = window.next;
      schedule.version++;
      schedule.retry_after = null; schedule.failure_count = 0; schedule.last_error = null;
      await repo.save(schedule);
      await this.event(manager, schedule, 'generated', null, { task_id: task.id, scheduled_for: window.scheduled, skipped: window.skipped });
      return true;
    });
  }

  async recordFailure(id: string, org: string, version: number, failures: number, now: Date) {
    const count = failures + 1;
    await this.db.transaction(async manager => {
      const retry = new Date(now.getTime() + Math.min(3600000, 60000 * 2 ** Math.min(count - 1, 6)));
      const result = await manager.getRepository(OperationSchedule).update({ id, organization_id: org, version, enabled: true }, {
        failure_count: count, last_error: 'generation_failed', retry_after: retry, version: version + 1,
      });
      if (result.affected) await manager.getRepository(OperationScheduleEvent).save({
        organization_id: org, schedule_id: id, actor_id: null, kind: 'failed', details: { retry_after: retry, failure_count: count },
      });
    });
  }
}
