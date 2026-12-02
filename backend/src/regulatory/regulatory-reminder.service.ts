import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Notification } from '../notifications/entities/notification.entity';
import { User } from '../iam/entities/user.entity';
import { OperationsService } from '../operations/operations.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { RegulatoryObligation } from './entities/regulatory-obligation.entity';
import { RegulatoryDocument } from './entities/regulatory-document.entity';

const REMINDER_INTERVAL_MS = 900_000; // 15 minutes
const REMINDER_COOLDOWN_MS = 20 * 60 * 60 * 1000; // at most one nudge per day
const BATCH_SIZE = 100;
// Both lead windows are capped at 365 days by validation, so a bounded scan
// window keeps the query portable across PostgreSQL and the SQLite dev runtime.
const MAX_LEAD_DAYS = 365;

function addDays(base: Date, days: number): string {
  const next = new Date(base.getTime() + days * 86_400_000);
  return next.toISOString().slice(0, 10);
}

/**
 * Compliance watch service.
 *
 * Statutory obligations and vault documents both degrade silently: a missed
 * GST return or an expired ISO certificate does not raise an error anywhere in
 * the application, it simply becomes a liability. This sweep turns upcoming
 * and overdue compliance work into workspace notifications and Operations
 * tasks, so the same signals that already drive purchasing work also drive
 * regulatory work.
 *
 * Multiple API instances share the work with PostgreSQL `SKIP LOCKED`, and a
 * per-row cooldown keeps reminders to one per day per item.
 */
@Injectable()
export class RegulatoryReminderService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(RegulatoryReminderService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly db: DataSource,
    @Optional() private readonly operations?: OperationsService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  onModuleInit() {
    if (process.env.REGULATORY_REMINDERS_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run(), REMINDER_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Claim due rows, notify workspace administrators and create tasks. */
  async run(): Promise<{
    obligations: number;
    documents: number;
    tasks: number;
    notifications: number;
  }> {
    if (this.running) {
      return { obligations: 0, documents: 0, tasks: 0, notifications: 0 };
    }
    this.running = true;
    try {
      return await this.db.transaction(async (manager) => {
        const now = new Date();
        const cooldownBefore = new Date(now.getTime() - REMINDER_COOLDOWN_MS);
        const todayKey = now.toISOString().slice(0, 10);
        const horizonKey = addDays(now, MAX_LEAD_DAYS);

        const obligationQb = manager
          .getRepository(RegulatoryObligation)
          .createQueryBuilder('obligation')
          .where('obligation.status NOT IN (:...closed)', {
            closed: ['filed', 'waived'],
          })
          .andWhere('obligation.due_date IS NOT NULL')
          .andWhere('obligation.due_date <= :horizon', { horizon: horizonKey })
          .andWhere(
            '(obligation.reminded_at IS NULL OR obligation.reminded_at < :cooldown)',
            { cooldown: cooldownBefore },
          )
          .orderBy('obligation.due_date', 'ASC')
          .take(BATCH_SIZE);
        const documentQb = manager
          .getRepository(RegulatoryDocument)
          .createQueryBuilder('document')
          .where('document.status NOT IN (:...closed)', {
            closed: ['revoked', 'superseded'],
          })
          .andWhere('document.expiry_date IS NOT NULL')
          .andWhere('document.expiry_date <= :horizon', { horizon: horizonKey })
          .andWhere(
            '(document.reminded_at IS NULL OR document.reminded_at < :cooldown)',
            { cooldown: cooldownBefore },
          )
          .orderBy('document.expiry_date', 'ASC')
          .take(BATCH_SIZE);

        if (this.db.options.type === 'postgres') {
          obligationQb.setLock('pessimistic_write').setOnLocked('skip_locked');
          documentQb.setLock('pessimistic_write').setOnLocked('skip_locked');
        }

        const [obligationRows, documentRows] = await Promise.all([
          obligationQb.getMany(),
          documentQb.getMany(),
        ]);

        // Per-row lead windows are applied in JS so the SQL stays portable.
        const obligations = obligationRows.filter(
          (row) => row.due_date! <= addDays(now, Math.max(row.reminder_days || 7, 0)),
        );
        const documents = documentRows.filter(
          (row) =>
            row.expiry_date! <=
            addDays(now, Math.max(row.renewal_lead_days || 30, 0)),
        );

        let notifications = 0;
        let tasks = 0;

        for (const obligation of obligations) {
          const overdue = obligation.due_date! <= todayKey;
          const recipients = await this.complianceRecipients(
            manager,
            obligation.organization_id,
          );
          for (const user of recipients) {
            await manager.getRepository(Notification).save(
              manager.getRepository(Notification).create({
                user_id: user.id,
                type: overdue
                  ? 'regulatory_obligation_overdue'
                  : 'regulatory_obligation_due',
                title: overdue
                  ? `Compliance overdue: ${obligation.obligation_number}`
                  : `Compliance due soon: ${obligation.obligation_number}`,
                body: obligation.title,
                priority: overdue ? 'high' : 'normal',
                action_data: {
                  action: `/workspace/regulatory?obligation=${obligation.id}`,
                  obligation_id: obligation.id,
                },
              }),
            );
            notifications += 1;
          }
          obligation.reminded_at = now;
          await manager.getRepository(RegulatoryObligation).save(obligation);

          if (overdue && this.operations) {
            try {
              await this.operations.create(
                {
                  id: obligation.owner_id || recipients[0]?.id,
                  organization_id: obligation.organization_id,
                  role: 'org_admin',
                },
                {
                  title: `Overdue compliance: ${obligation.obligation_number} ${obligation.title}`.slice(
                    0,
                    200,
                  ),
                  description: `${obligation.title} was due on ${obligation.due_date} (${obligation.authority || 'regulatory'}). File it or waive it with a reason.`,
                  priority: Number(obligation.penalty_amount || 0) > 0 ? 'high' : 'normal',
                  due_at: new Date().toISOString(),
                },
                `regulatory_obligation:${obligation.id}`,
              );
              tasks += 1;
            } catch (err: any) {
              this.logger.warn(
                `Operations task creation failed for obligation ${obligation.id}: ${err?.message || err}`,
              );
            }
          }
          await this.webhooks?.dispatchEvent(
            obligation.organization_id,
            overdue ? 'regulatory.obligation_overdue' : 'regulatory.obligation_due',
            {
              obligation_id: obligation.id,
              obligation_number: obligation.obligation_number,
              due_date: obligation.due_date,
              overdue,
            },
          );
        }

        for (const document of documents) {
          const expired = document.expiry_date! <= todayKey;
          const recipients = await this.complianceRecipients(
            manager,
            document.organization_id,
          );
          for (const user of recipients) {
            await manager.getRepository(Notification).save(
              manager.getRepository(Notification).create({
                user_id: user.id,
                type: expired
                  ? 'regulatory_document_expired'
                  : 'regulatory_document_expiring',
                title: expired
                  ? `Compliance document expired: ${document.document_number}`
                  : `Compliance document expiring: ${document.document_number}`,
                body: `${document.title}${document.expiry_date ? ` · validity ends ${document.expiry_date}` : ''}`,
                priority: expired ? 'high' : 'normal',
                action_data: {
                  action: `/workspace/regulatory?document=${document.id}`,
                  document_id: document.id,
                },
              }),
            );
            notifications += 1;
          }
          document.reminded_at = now;
          await manager.getRepository(RegulatoryDocument).save(document);

          if (expired && this.operations) {
            try {
              await this.operations.create(
                {
                  id: document.created_by || recipients[0]?.id,
                  organization_id: document.organization_id,
                  role: 'org_admin',
                },
                {
                  title: `Renew compliance document: ${document.document_number}`.slice(
                    0,
                    200,
                  ),
                  description: `${document.title} expired on ${document.expiry_date}. Upload the renewed generation to keep the vault current.`,
                  priority: 'high',
                  due_at: new Date().toISOString(),
                },
                `regulatory_document:${document.id}`,
              );
              tasks += 1;
            } catch (err: any) {
              this.logger.warn(
                `Operations task creation failed for document ${document.id}: ${err?.message || err}`,
              );
            }
          }
          await this.webhooks?.dispatchEvent(
            document.organization_id,
            expired ? 'regulatory.document_expired' : 'regulatory.document_expiring',
            {
              document_id: document.id,
              document_number: document.document_number,
              expiry_date: document.expiry_date,
              expired,
            },
          );
        }

        return {
          obligations: obligations.length,
          documents: documents.length,
          tasks,
          notifications,
        };
      });
    } catch (error) {
      this.logger.warn(
        `Compliance reminder sweep failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return { obligations: 0, documents: 0, tasks: 0, notifications: 0 };
    } finally {
      this.running = false;
    }
  }

  /** Workspace members who act on compliance: org admins and owners. */
  private async complianceRecipients(
    manager: EntityManager,
    orgId: string,
  ): Promise<User[]> {
    return manager.getRepository(User).find({
      where: [
        { organization_id: orgId, role: 'org_admin', status: 'active' },
        { organization_id: orgId, role: 'owner', status: 'active' },
        { organization_id: orgId, role: 'super_admin', status: 'active' },
        { organization_id: orgId, role: 'workspace_owner', status: 'active' },
      ],
      take: 20,
    });
  }
}