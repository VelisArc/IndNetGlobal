import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { JobHealthService } from '../observability/job-health.service';
import { OperationTask } from './entities/operation-task.entity';
import { ShipmentIncident } from '../shipment/entities/shipment-incident.entity';
import { User } from '../iam/entities/user.entity';
import { NotificationService, StagedNotifications } from '../notifications/services/notification.service';

/** Persist reminders, delivery jobs and deduplication markers in one transaction. */
@Injectable()
export class OperationsReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OperationsReminderService.name);
  private timer?: NodeJS.Timeout;
  private inFlight?: Promise<{ reminded: number }>;
  private stopping = false;

  constructor(private readonly db: DataSource, private readonly jobHealth: JobHealthService,
    private readonly notifications: NotificationService) {}

  onModuleInit() {
    if (process.env.OPERATIONS_REMINDERS_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run(), 60000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    await this.inFlight;
  }

  run(): Promise<{ reminded: number }> {
    if (this.stopping || this.inFlight) return Promise.resolve({ reminded: 0 });
    const work = this.sweep();
    this.inFlight = work;
    void work.finally(() => { if (this.inFlight === work) this.inFlight = undefined; }).catch(() => undefined);
    return work;
  }

  private async sweep(): Promise<{ reminded: number }> {
    const finish = this.jobHealth.begin('operations_reminders');
    try {
      const result = await this.db.transaction(async (manager) => {
        const now = new Date();
        const staged: StagedNotifications[] = [];
        const activeMember = (q: any, alias: string) =>
          `EXISTS ${q.subQuery().select('1').from(User, 'member')
            .where(`CAST(member.id AS text) = CAST(${alias}.assignee_id AS text) AND CAST(member.organization_id AS text) = CAST(${alias}.organization_id AS text) AND member.status = :activeMember`)
            .getQuery()}`;
        const tasksQb = manager.getRepository(OperationTask).createQueryBuilder('task')
          .where('task.due_at < :now AND task.overdue_notified_at IS NULL', { now })
          .andWhere('task.status NOT IN (:...terminal)', { terminal: ['done', 'cancelled'] })
          .andWhere('task.assignee_id IS NOT NULL')
          .andWhere(q => activeMember(q, 'task'), { activeMember: 'active' })
          .orderBy('task.due_at', 'ASC').addOrderBy('task.id', 'ASC').take(100);
        if (this.db.options.type === 'postgres') tasksQb.setLock('pessimistic_write').setOnLocked('skip_locked');
        const tasks = await tasksQb.getMany();
        for (const task of tasks) {
          staged.push(await this.notifications.stageWorkspaceNotification(manager, task.organization_id, {
            type: 'operations_task_overdue', title: 'Operations task overdue',
            body: 'An assigned operations task is overdue. Open the task to review it.',
            priority: 'high', metadata: { action: `/workspace/operations?task=${task.id}`, task_id: task.id },
          }, { userId: task.assignee_id, workspaceWebhook: false }));
          await manager.getRepository(OperationTask).update(task.id, { overdue_notified_at: now });
        }
        const incidentsQb = manager.getRepository(ShipmentIncident).createQueryBuilder('incident')
          .where('incident.due_at < :now AND incident.overdue_notified_at IS NULL', { now })
          .andWhere('incident.status IN (:...active) AND incident.assignee_id IS NOT NULL', { active: ['open', 'investigating'] })
          .andWhere(q => activeMember(q, 'incident'), { activeMember: 'active' })
          .orderBy('incident.due_at', 'ASC').addOrderBy('incident.id', 'ASC').take(100);
        if (this.db.options.type === 'postgres') incidentsQb.setLock('pessimistic_write').setOnLocked('skip_locked');
        const incidents = await incidentsQb.getMany();
        for (const incident of incidents) {
          staged.push(await this.notifications.stageWorkspaceNotification(manager, incident.organization_id, {
            type: 'shipment_incident_overdue', title: 'Shipment incident overdue',
            body: 'An assigned shipment incident is overdue. Open the incident to review it.',
            priority: 'high', metadata: { action: `/workspace/shipments?incident=${incident.id}`, incident_id: incident.id },
          }, { userId: incident.assignee_id, workspaceWebhook: false }));
          await manager.getRepository(ShipmentIncident).update(incident.id, { overdue_notified_at: now });
        }
        return { reminded: tasks.length + incidents.length, staged };
      });
      await this.notifications.publishStaged(result.staged);
      await finish();
      return { reminded: result.reminded };
    } catch (error) {
      await finish(true);
      this.logger.warn(`Overdue reminder sweep failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return { reminded: 0 };
    }
  }
}
