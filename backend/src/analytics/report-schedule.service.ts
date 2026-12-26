import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { User } from '../iam/entities/user.entity';
import { NotificationService, StagedNotifications } from '../notifications/services/notification.service';
import { dueScheduleWindow } from '../operations/schedule-calendar';
import { SCHEDULE_FREQUENCIES, ScheduleFrequency } from '../operations/entities/operation-schedule.entity';
import { requireDate, requireEnum, requireUuid } from '../utils/validation.util';
import { canManageWorkspaceReports } from '../utils/report-access.util';
import { AnalyticsService } from './analytics.service';
import { Report } from './entities';
import { ReportSchedule, ReportScheduleRun } from './entities/report-schedule.entity';

type ScheduleInput = { frequency: ScheduleFrequency; next_due_at: string; enabled: boolean };

@Injectable()
export class ReportScheduleService {
  private readonly logger = new Logger(ReportScheduleService.name);
  constructor(private readonly db: DataSource, private readonly analytics: AnalyticsService,
    private readonly audit: AuditService, private readonly notifications: NotificationService) {}

  private async schedule(manager: EntityManager, org: string, id: string, lock = false) {
    const row = await manager.getRepository(ReportSchedule).findOne({
      where: { id, organization_id: org },
      ...(lock && this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!row) throw new NotFoundException('Report schedule not found');
    return row;
  }

  private input(body: ScheduleInput) {
    const frequency = requireEnum(body?.frequency, 'frequency', SCHEDULE_FREQUENCIES);
    const next = requireDate(body?.next_due_at, 'next_due_at');
    if (typeof body?.enabled !== 'boolean') throw new BadRequestException('enabled must be boolean');
    return { frequency, next_due_at: next, anchor_day: next.getUTCDate(), enabled: body.enabled };
  }

  private future(date: Date) {
    if (date.getTime() <= Date.now()) throw new BadRequestException('Next run must be in the future');
  }

  private async log(manager: EntityManager, org: string, actor: string, action: string, id: string) {
    await this.audit.log({ organization_id: org, actor_user_id: actor, action,
      resource_type: 'report_schedule', resource_id: id }, manager);
  }

  async list(org: string, definition: string, page = 1, limit = 25) {
    requireUuid(definition, 'definition_id');
    const [items, total] = await this.db.getRepository(ReportSchedule).findAndCount({
      where: { organization_id: org, definition_id: definition, archived: false },
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { items, total, page, total_pages: Math.ceil(total / limit) };
  }

  async create(org: string, actor: string, definition: string, request: string, body: ScheduleInput) {
    requireUuid(definition, 'definition_id'); requireUuid(request, 'request_id');
    const input = this.input(body);
    const hash = createHash('sha256').update(JSON.stringify([definition, input])).digest('hex');
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(ReportSchedule);
      const existing = await repo.createQueryBuilder('s').addSelect('s.request_hash')
        .where('s.organization_id = :org AND s.request_id = :request', { org, request }).getOne();
      if (existing) {
        if (existing.request_hash !== hash || existing.owner_id !== actor)
          throw new ConflictException('Request ID was used for a different schedule');
        delete (existing as Partial<ReportSchedule>).request_hash;
        return existing;
      }
      this.future(input.next_due_at);
      // Serialize creation with definition deletion. A shared lock permits concurrent creators.
      const report = await manager.getRepository(Report).findOne({
        where: { id: definition, organization_id: org, status: 'saved' },
        ...(this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {}),
      });
      if (!report) throw new NotFoundException('Saved report definition not found');
      // A unique request key also resolves concurrent retries across instances.
      const insertQuery = repo.createQueryBuilder().insert().values({ ...input, organization_id: org, definition_id: definition,
        owner_id: actor, request_id: request, request_hash: hash }).orIgnore();
      if (this.db.options.type === 'postgres') insertQuery.returning('id');
      const inserted = await insertQuery.execute();
      const saved = await repo.createQueryBuilder('s').addSelect('s.request_hash')
        .where('s.organization_id = :org AND s.request_id = :request', { org, request }).getOneOrFail();
      if (saved.request_hash !== hash || saved.owner_id !== actor)
        throw new ConflictException('Request ID was used for a different schedule');
      delete (saved as Partial<ReportSchedule>).request_hash;
      if (this.db.options.type !== 'postgres' || inserted.raw.length)
        await this.log(manager, org, actor, 'report_schedule.created', saved.id);
      return saved;
    });
  }

  async update(org: string, actor: string, id: string, version: number, body: ScheduleInput) {
    const input = this.input(body);
    if (input.enabled) this.future(input.next_due_at);
    return this.db.transaction(async manager => {
      const row = await this.schedule(manager, org, id, true);
      if (row.archived || row.version !== version) throw new ConflictException('Schedule changed. Refresh and retry.');
      if (row.frequency === input.frequency && new Date(row.next_due_at).getTime() === input.next_due_at.getTime())
        input.anchor_day = row.anchor_day;
      Object.assign(row, input, { owner_id: actor, version: row.version + 1, retry_after: null,
        failure_count: 0, last_error: null });
      await manager.getRepository(ReportSchedule).save(row);
      await this.log(manager, org, actor, 'report_schedule.updated', id);
      return row;
    });
  }

  async archive(org: string, actor: string, id: string, version: number) {
    return this.db.transaction(async manager => {
      const row = await this.schedule(manager, org, id, true);
      if (row.archived) return { archived: true };
      if (row.version !== version) throw new ConflictException('Schedule changed. Refresh and retry.');
      Object.assign(row, { archived: true, enabled: false, version: row.version + 1 });
      await manager.getRepository(ReportSchedule).save(row);
      await this.log(manager, org, actor, 'report_schedule.archived', id);
      return { archived: true };
    });
  }

  async history(org: string, id: string, page: number, limit: number) {
    await this.schedule(this.db.manager, org, id);
    const [items, total] = await this.db.getRepository(ReportScheduleRun).findAndCount({
      where: { organization_id: org, schedule_id: id }, order: { scheduled_at: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit, take: limit,
    });
    return { items, total, page, total_pages: Math.ceil(total / limit) };
  }

  async generate(candidate: ReportSchedule, now: Date) {
    const window = dueScheduleWindow(new Date(candidate.next_due_at), candidate.frequency, candidate.anchor_day, now);
    if (!window) return;
    const definition = await this.db.getRepository(Report).findOneBy({
      id: candidate.definition_id, organization_id: candidate.organization_id, status: 'saved',
    });
    const data = definition ? await this.analytics.generateReport(candidate.organization_id, definition.type, definition.parameters || {}) : null;
    let staged: StagedNotifications | undefined;
    await this.db.transaction(async manager => {
      const row = await this.schedule(manager, candidate.organization_id, candidate.id, true);
      if (!row.enabled || row.archived || row.version !== candidate.version ||
          new Date(row.next_due_at).getTime() !== new Date(candidate.next_due_at).getTime()) return;
      const lock = this.db.options.type === 'postgres' ? { lock: { mode: 'pessimistic_read' as const } } : {};
      const owner = await manager.getRepository(User).findOne({ where: {
        id: row.owner_id, organization_id: row.organization_id, status: 'active',
      }, ...lock });
      const current = await manager.getRepository(Report).findOne({ where: {
        id: row.definition_id, organization_id: row.organization_id, status: 'saved',
      }, ...lock });
      const allowed = owner && canManageWorkspaceReports(owner.role);
      if (!allowed || !current || !definition || current.type !== definition.type ||
          JSON.stringify(current.parameters) !== JSON.stringify(definition.parameters)) {
        Object.assign(row, { enabled: false, last_error: !allowed ? 'Owner no longer authorized' : 'Definition unavailable or changed',
          version: row.version + 1 });
        await manager.getRepository(ReportSchedule).save(row);
        return;
      }
      const reports = manager.getRepository(Report);
      const snapshot = await reports.save(reports.create({ organization_id: row.organization_id,
        definition_id: current.id, name: current.name, type: current.type, parameters: current.parameters || {},
        data, format: 'json', status: 'generated', generated_by: row.owner_id }));
      await manager.getRepository(ReportScheduleRun).save({ organization_id: row.organization_id,
        schedule_id: row.id, scheduled_at: window.scheduled, snapshot_id: snapshot.id, skipped: window.skipped });
      await this.audit.log({ organization_id: row.organization_id, actor_user_id: row.owner_id,
        action: 'report.generated', resource_type: 'analytics_report', resource_id: snapshot.id,
        metadata: { definition_id: current.id, schedule_id: row.id } }, manager);
      // Report events are private to the owner and never sent to workspace webhooks.
      staged = await this.notifications.stageWorkspaceNotification(manager, row.organization_id,
        { type: 'report_generated', priority: 'normal', title: 'Scheduled report ready',
          body: 'A new report snapshot is ready in Workspace Reports.',
          metadata: { action: '/workspace/analytics', report_id: snapshot.id } },
        { userId: row.owner_id, workspaceWebhook: false });
      Object.assign(row, { next_due_at: window.next, last_generated_at: now, retry_after: null,
        failure_count: 0, last_error: null, version: row.version + 1 });
      await manager.getRepository(ReportSchedule).save(row);
    });
    if (staged) {
      try { await this.notifications.publishStaged([staged]); }
      catch { this.logger.warn('Could not publish scheduled report notification'); }
    }
  }

  async failure(candidate: ReportSchedule, now: Date) {
    await this.db.transaction(async manager => {
      const row = await this.schedule(manager, candidate.organization_id, candidate.id, true);
      if (!row.enabled || row.archived || row.version !== candidate.version) return;
      const count = Math.min(row.failure_count + 1, 1000000);
      Object.assign(row, { failure_count: count, last_error: 'Snapshot generation failed',
        retry_after: new Date(now.getTime() + Math.min(3600000, 60000 * 2 ** Math.min(count - 1, 6))),
        version: row.version + 1 });
      await manager.getRepository(ReportSchedule).save(row);
    });
  }
}
