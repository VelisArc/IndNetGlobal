import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { JobHealthService } from '../observability/job-health.service';
import { DataSource } from 'typeorm';
import { OperationTask } from './entities/operation-task.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { User } from '../iam/entities/user.entity';
import { ShipmentIncident } from '../shipment/entities/shipment-incident.entity';

/** Persist overdue reminders and their deduplication marker in one transaction.
 * PostgreSQL workers share the queue using SKIP LOCKED across overlapping instances.
 */
@Injectable()
export class OperationsReminderService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(OperationsReminderService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: DataSource, private readonly jobHealth: JobHealthService) {}
  onModuleInit() {
    if (process.env.OPERATIONS_REMINDERS_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run(), 60000);
    this.timer.unref?.();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async run() {
    if (this.running) return { reminded: 0 };
    this.running = true;
    const finish = this.jobHealth.begin('operations_reminders');
    try {
      const reminded = await this.db.transaction(async (manager) => {
        const qb = manager
          .getRepository(OperationTask)
          .createQueryBuilder('task')
          .where('task.due_at < :now AND task.overdue_notified_at IS NULL', {
            now: new Date(),
          })
          .andWhere('task.status NOT IN (:...terminal)', {
            terminal: ['done', 'cancelled'],
          })
          .andWhere('task.assignee_id IS NOT NULL')
          .andWhere(
            (q) =>
              `EXISTS ${q.subQuery().select('1').from(User, 'member').where('member.id = task.assignee_id AND CAST(member.organization_id AS text) = CAST(task.organization_id AS text) AND member.status = :active').getQuery()}`,
            { active: 'active' },
          )
          .orderBy('task.due_at', 'ASC')
          .addOrderBy('task.id', 'ASC')
          .take(100);
        if (this.db.options.type === 'postgres')
          qb.setLock('pessimistic_write').setOnLocked('skip_locked');
        const tasks = await qb.getMany();
        for (const task of tasks) {
          await manager.getRepository(Notification).save(
            manager.getRepository(Notification).create({
              user_id: task.assignee_id,
              type: 'operations_task_overdue',
              title: 'Operations task overdue',
              body: task.title,
              priority: 'high',
              action_data: {
                action: `/workspace/operations?task=${task.id}`,
                task_id: task.id,
              },
            }),
          );
          await manager
            .getRepository(OperationTask)
            .update(task.id, { overdue_notified_at: new Date() });
        }
        const incidentsQb = manager.getRepository(ShipmentIncident)
          .createQueryBuilder('incident')
          .where('incident.due_at < :now AND incident.overdue_notified_at IS NULL', { now: new Date() })
          .andWhere('incident.status IN (:...active) AND incident.assignee_id IS NOT NULL', {
            active: ['open', 'investigating'],
          })
          .andWhere((q) => `EXISTS ${q.subQuery().select('1').from(User, 'member')
            .where('CAST(member.id AS text) = incident.assignee_id AND CAST(member.organization_id AS text) = incident.organization_id AND member.status = :activeMember')
            .getQuery()}`, { activeMember: 'active' })
          .orderBy('incident.due_at', 'ASC').addOrderBy('incident.id', 'ASC').take(100);
        if (this.db.options.type === 'postgres')
          incidentsQb.setLock('pessimistic_write').setOnLocked('skip_locked');
        const incidents = await incidentsQb.getMany();
        for (const incident of incidents) {
          await manager.getRepository(Notification).save({
            user_id: incident.assignee_id,
            type: 'shipment_incident_overdue',
            title: 'Shipment incident overdue',
            body: `Resolve shipment ${incident.type} incident`,
            priority: 'high',
            action_data: { action: `/workspace/shipments?incident=${incident.id}`, incident_id: incident.id },
          });
          await manager.getRepository(ShipmentIncident).update(incident.id, { overdue_notified_at: new Date() });
        }
        return tasks.length + incidents.length;
      });
      await finish();
      return { reminded };
    } catch (error) {
      await finish(true);
      this.logger.warn(
        `Overdue task sweep failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return { reminded: 0 };
    } finally {
      this.running = false;
    }
  }
}
