import { ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { In, MoreThan, Repository } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import { User } from '../../iam/entities/user.entity';
import { JobHealthService } from '../../observability/job-health.service';
import { DeliveryJobStatus, NotificationDeliveryJob } from '../entities/notification-delivery-job.entity';
import { workspaceNotificationChannels } from '../notification-channel-policy';
import { canManageWorkspaceReports } from '../../utils/report-access.util';
import { deliverWorkspaceWebhook, webhookAdminEnabled, webhookFingerprint, workspaceWebhook } from '../workspace-webhook';
import { NotificationService } from './notification.service';
import { WorkspaceWebhookConfigService } from './workspace-webhook-config.service';

const INTERVAL_MS = 30_000;
const LEASE_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_AGE_MS = 23 * 60 * 60_000;
const RETRY_DELAYS = [60_000, 300_000, 1_800_000, 7_200_000];

@Injectable()
export class NotificationDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationDeliveryWorker.name);
  private timer?: NodeJS.Timeout;
  private kickoff?: NodeJS.Timeout;
  private stopping = false;
  private inFlight?: Promise<{ claimed: number; sent: number; skipped: number; retried: number; failed: number }>;

  constructor(
    @InjectRepository(NotificationDeliveryJob) private readonly jobs: Repository<NotificationDeliveryJob>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly notifications: NotificationService,
    private readonly health: JobHealthService,
    private readonly audit: AuditService,
    @Optional() private readonly webhookConfig?: WorkspaceWebhookConfigService,
  ) {}

  onModuleInit() {
    if (process.env.NOTIFICATION_DELIVERIES_ENABLED === 'false') return;
    this.kickoff = setTimeout(() => void this.run(), 10_000);
    this.timer = setInterval(() => void this.run(), INTERVAL_MS);
    this.kickoff.unref?.();
    this.timer.unref?.();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.kickoff) clearTimeout(this.kickoff);
    if (this.timer) clearInterval(this.timer);
    if (!this.inFlight) return;
    let timeout: NodeJS.Timeout;
    try {
      await Promise.race([
        this.inFlight.catch(() => undefined),
        new Promise<void>(resolve => { timeout = setTimeout(() => {
          this.logger.warn('Notification drain timed out; active leases will recover');
          resolve();
        }, 15_000); }),
      ]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  private dueWhere() {
    return "((status = 'pending' AND available_at <= :now) OR " +
      "(status = 'processing' AND lease_until <= :now))";
  }

  /** Claims are conditional so several API instances can safely share the queue. */
  private async claim(id: string, now: Date): Promise<NotificationDeliveryJob | null> {
    const token = randomUUID();
    const result = await this.jobs.createQueryBuilder().update(NotificationDeliveryJob)
      .set({ status: 'processing', lease_token: token, lease_until: new Date(now.getTime() + LEASE_MS),
        attempts: () => 'attempts + 1' })
      .where('id = :id', { id }).andWhere(this.dueWhere(), { now }).execute();
    if (result.affected !== 1) return null;
    return this.jobs.findOne({ where: { id, lease_token: token } });
  }

  private async finish(job: NotificationDeliveryJob, values: Partial<NotificationDeliveryJob>) {
    await this.jobs.update({ id: job.id, lease_token: job.lease_token! }, {
      ...values, lease_token: null, lease_until: null,
    });
  }

  private async deliver(job: NotificationDeliveryJob, now: Date): Promise<'sent' | 'skipped' | 'retried' | 'failed'> {
    if (now.getTime() - new Date(job.created_at).getTime() >= MAX_AGE_MS) {
      await this.finish(job, { status: 'skipped', completed_at: now, last_error: 'delivery_expired' });
      return 'skipped';
    }
    if (job.attempts > MAX_ATTEMPTS) {
      await this.finish(job, { status: 'failed', completed_at: now, last_error: 'attempt_limit_reached' });
      return 'failed';
    }
    if (job.channel === 'webhook') {
      const url = this.webhookConfig ? await this.webhookConfig.resolve(job.recipient_org_id) : workspaceWebhook(job.recipient_org_id);
      // Consent belongs to the workspace. The administrator selected when the
      // event was queued may have opted out while another remains opted in.
      const admins = url && webhookFingerprint(url) === job.recipient_fingerprint
        ? await this.users.find({
          where: { organization_id: job.recipient_org_id, status: 'active',
            role: In(['org_admin', 'workspace_owner']) },
          select: ['id', 'role', 'preferences'],
        }) : [];
      if (!url || !admins.some(webhookAdminEnabled)) {
        await this.finish(job, { status: 'skipped', completed_at: now, last_error: 'webhook_unavailable_or_opted_out' });
        await this.notifications.recordWebhookDelivery(job, 'skipped');
        return 'skipped';
      }
      let sent = false;
      try {
        sent = await deliverWorkspaceWebhook(url, job.subject, job.body, job.event_id);
      } catch {
        // Treat unexpected transport failures like provider failures so the
        // retry schedule and attempt limit still apply.
      }
      if (sent || job.attempts >= MAX_ATTEMPTS) {
        const status = sent ? 'sent' : 'failed';
        await this.finish(job, { status, completed_at: now, last_error: sent ? null : 'webhook_unavailable' });
        await this.notifications.recordWebhookDelivery(job, status);
        return status;
      }
      await this.finish(job, { status: 'pending', last_error: 'webhook_unavailable',
        available_at: new Date(now.getTime() + RETRY_DELAYS[Math.min(job.attempts - 1, RETRY_DELAYS.length - 1)]) });
      return 'retried';
    }
    const user = await this.users.findOne({
      where: { id: job.recipient_user_id, organization_id: job.recipient_org_id, status: 'active' },
      select: ['id', 'email', 'email_verified', 'preferences', 'role'],
    });
    const fingerprint = user?.email ? createHash('sha256').update(user.email.trim().toLowerCase()).digest('hex') : '';
    if (!user || !user.email_verified || !user.email || fingerprint !== job.recipient_fingerprint ||
        (job.notification_type === 'report_generated' && !canManageWorkspaceReports(user.role)) ||
        !workspaceNotificationChannels(user.preferences, job.notification_type).email) {
      await this.finish(job, { status: 'skipped', completed_at: now, last_error: 'recipient_unavailable_or_opted_out' });
      return 'skipped';
    }
    let sent = false;
    try {
      sent = await this.notifications.sendEmail({
        to: user.email, subject: job.subject, text: job.body,
        recipient_user_id: user.id, notification_type: job.notification_type, idempotencyKey: job.id,
      });
    } catch {
      // Provider details remain in the restricted delivery log.
    }
    if (sent) {
      await this.finish(job, { status: 'sent', completed_at: now, last_error: null });
      return 'sent';
    }
    if (job.attempts >= MAX_ATTEMPTS) {
      await this.finish(job, { status: 'failed', completed_at: now, last_error: 'provider_unavailable' });
      return 'failed';
    }
    await this.finish(job, { status: 'pending', last_error: 'provider_unavailable',
      available_at: new Date(now.getTime() + RETRY_DELAYS[Math.min(job.attempts - 1, RETRY_DELAYS.length - 1)]) });
    return 'retried';
  }

  run(now = new Date()): Promise<{ claimed: number; sent: number; skipped: number; retried: number; failed: number }> {
    if (this.stopping || this.inFlight) return Promise.resolve({ claimed: 0, sent: 0, skipped: 0, retried: 0, failed: 0 });
    const sweep = this.executeSweep(now);
    this.inFlight = sweep;
    void sweep.finally(() => { if (this.inFlight === sweep) this.inFlight = undefined; }).catch(() => undefined);
    return sweep;
  }

  private async executeSweep(now: Date) {
    const result = { claimed: 0, sent: 0, skipped: 0, retried: 0, failed: 0 };
    const finishHealth = this.health.begin('notification_deliveries');
    const started = Date.now();
    const currentTime = () => new Date(now.getTime() + Date.now() - started);
    let unhealthy = false;
    try {
      const candidates = await this.jobs.createQueryBuilder('job')
        .where(this.dueWhere(), { now }).orderBy('job.available_at', 'ASC').addOrderBy('job.id', 'ASC')
        .select(['job.id']).take(50).getMany();
      let index = 0;
      const work = async () => {
        while (!this.stopping && index < candidates.length) {
          const candidate = candidates[index++];
          try {
            const job = await this.claim(candidate.id, currentTime());
            if (!job) continue;
            result.claimed++;
            result[await this.deliver(job, currentTime())]++;
            // Keep each instance below the default provider request rate.
            if (index < candidates.length) await new Promise(resolve => setTimeout(resolve, 550));
          } catch (error) {
            unhealthy = true;
            this.logger.warn('Notification job will be recovered after its lease expires');
          }
        }
      };
      await work();
      return result;
    } catch (error) {
      unhealthy = true;
      this.logger.error('Notification delivery sweep failed');
      return result;
    } finally {
      await finishHealth(unhealthy || result.failed > 0);
    }
  }

  async listForWorkspace(orgId: string, page: number, limit: number,
    filters: { status?: DeliveryJobStatus; channel?: 'email' | 'webhook' } = {}) {
    if (!orgId) throw new NotFoundException('Workspace not found');
    const [items, total] = await this.jobs.findAndCount({
      where: { recipient_org_id: orgId, ...filters },
      select: ['id', 'recipient_user_id', 'channel', 'status', 'notification_type', 'subject',
        'attempts', 'available_at', 'last_error', 'created_at', 'completed_at'],
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    const counts = await this.jobs.createQueryBuilder('job')
      .select('job.status', 'status').addSelect('COUNT(*)', 'count')
      .where('job.recipient_org_id = :orgId', { orgId })
      .groupBy('job.status').getRawMany<{ status: DeliveryJobStatus; count: string }>();
    const summary = { pending: 0, processing: 0, sent: 0, skipped: 0, failed: 0 };
    for (const row of counts) {
      if (Object.prototype.hasOwnProperty.call(summary, row.status)) summary[row.status] = Number(row.count);
    }
    const retryCutoff = Date.now() - MAX_AGE_MS;
    return {
      items: items.map(({ id, recipient_user_id, channel, status, notification_type, subject,
        attempts, available_at, last_error, created_at, completed_at }) => ({
        id, recipient_user_id, channel, status, notification_type, subject,
        attempts, available_at, last_error, created_at, completed_at,
        retryable: status === 'failed' && new Date(created_at).getTime() > retryCutoff,
      })),
      summary, total, page, limit, total_pages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /** Cancel only unclaimed work. A processing job may already be at the provider. */
  async cancelPending(orgId: string, id: string, actorId: string) {
    if (!orgId || !actorId) throw new NotFoundException('Workspace not found');
    return this.jobs.manager.transaction(async manager => {
      const repo = manager.getRepository(NotificationDeliveryJob);
      const result = await repo.update({ id, recipient_org_id: orgId, status: 'pending' }, {
        status: 'skipped', completed_at: new Date(), last_error: 'operator_cancelled',
        lease_token: null, lease_until: null,
      });
      if (result.affected !== 1) {
        const exists = await repo.exist({ where: { id, recipient_org_id: orgId } });
        if (!exists) throw new NotFoundException('Delivery job not found');
        throw new ConflictException('Only pending deliveries can be cancelled');
      }
      await this.audit.log({ organization_id: orgId, actor_user_id: actorId,
        action: 'notification.delivery.cancel', resource_type: 'notification_delivery_job', resource_id: id }, manager);
      return { id, status: 'skipped' as const };
    });
  }

  async retryFailed(orgId: string, id: string, actorId: string) {
    if (!orgId || !actorId) throw new NotFoundException('Workspace not found');
    return this.jobs.manager.transaction(async manager => {
      const repo = manager.getRepository(NotificationDeliveryJob);
      const result = await repo.update({ id, recipient_org_id: orgId, status: 'failed',
        created_at: MoreThan(new Date(Date.now() - MAX_AGE_MS)) }, {
        status: 'pending', attempts: 0, available_at: new Date(), completed_at: null,
        lease_token: null, lease_until: null, last_error: null,
      });
      if (result.affected !== 1) {
        const exists = await repo.exist({ where: { id, recipient_org_id: orgId } });
        if (!exists) throw new NotFoundException('Delivery job not found');
        throw new ConflictException('Only failed delivery jobs less than 23 hours old can be retried');
      }
      await this.audit.log({ organization_id: orgId, actor_user_id: actorId,
        action: 'notification.delivery.retry', resource_type: 'notification_delivery_job', resource_id: id }, manager);
      return { id, status: 'pending' };
    });
  }
}
