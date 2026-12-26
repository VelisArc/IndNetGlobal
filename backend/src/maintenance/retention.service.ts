import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JobHealthService } from '../observability/job-health.service';
import { In, LessThan, Repository } from 'typeorm';
import { Session } from '../auth/entities/session.entity';
import { PasswordReset } from '../auth/entities/password-reset.entity';
import { EmailVerification } from '../auth/entities/email-verification.entity';
import { NotificationDeliveryLog } from '../notifications/entities/notification-delivery-log.entity';
import { NotificationDeliveryJob } from '../notifications/entities/notification-delivery-job.entity';
import { PrivacyDeletionService } from '../auth/services/privacy-deletion.service';
import { IntegrationDelivery } from '../integrations/entities/integration-delivery.entity';

const DAY_MS = 86_400_000;

/**
 * Removes short-lived rows that would otherwise grow forever on a small
 * self-hosted database. Every window is deliberately conservative:
 *
 *  - sessions: inactive *and* expired for more than 7 days,
 *  - password resets: expired for more than 1 day,
 *  - email verifications: expired for more than 1 day,
 *  - delivery logs and completed jobs: older than 90 days (audit_logs are never pruned).
 *
 * The sweep runs once shortly after boot and then hourly. Timers are
 * unref'd so tests and one-off CLI runs are not kept alive by them.
 */
@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private timer?: NodeJS.Timeout;
  private kickoff?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly jobHealth: JobHealthService,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(PasswordReset)
    private readonly resetRepo: Repository<PasswordReset>,
    @InjectRepository(EmailVerification)
    private readonly verificationRepo: Repository<EmailVerification>,
    @InjectRepository(NotificationDeliveryLog)
    private readonly deliveryLogRepo: Repository<NotificationDeliveryLog>,
    @InjectRepository(NotificationDeliveryJob)
    private readonly deliveryJobRepo: Repository<NotificationDeliveryJob>,
    private readonly privacyDeletion: PrivacyDeletionService,
  ) {}

  onModuleInit(): void {
    this.kickoff = setTimeout(() => void this.run(), 60_000);
    this.kickoff.unref?.();
    this.timer = setInterval(() => void this.run(), 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.kickoff) clearTimeout(this.kickoff);
    if (this.timer) clearInterval(this.timer);
  }

  async run(now: Date = new Date()): Promise<{
    sessions: number;
    password_resets: number;
    email_verifications: number;
    delivery_logs: number;
    delivery_jobs: number;
    integration_deliveries: number;
    deletions_applied: number;
    accounts_purged: number;
    deletion_otps_pruned: number;
    reminders_sent: number;
  }> {
    const result = {
      sessions: 0,
      password_resets: 0,
      email_verifications: 0,
      delivery_logs: 0,
      delivery_jobs: 0,
      integration_deliveries: 0,
      deletions_applied: 0,
      accounts_purged: 0,
      deletion_otps_pruned: 0,
      reminders_sent: 0,
    };
    if (this.running) return result;
    this.running = true;
    const finish = this.jobHealth.begin('retention');
    const runner = this.sessionRepo.manager.connection.createQueryRunner();
    let locked = false, failed = false;
    const cutoff = (days: number) => new Date(now.getTime() - days * DAY_MS);
    const sweep = async (key: keyof typeof result, entity: any, criteria: object, dateColumn: string) => {
      try {
        const repo: Repository<any> = runner.manager.getRepository(entity);
        // Bound each pass and recheck eligibility at deletion time. A row may
        // have changed since the candidate query was executed.
        for (let batch = 0; batch < 10; batch++) {
          const rows = await repo.find({ where: criteria, select: { id: true }, order: { [dateColumn]: 'ASC', id: 'ASC' }, take: 1000 });
          if (!rows.length) break;
          const deleted = await repo.delete({ ...criteria, id: In(rows.map(row => row.id)) });
          result[key] += deleted.affected || 0;
          if (rows.length < 1000 || !deleted.affected) break;
          if (batch === 9) this.logger.warn('Retention sweep reached the batch limit for ' + key);
        }
      } catch (error) {
        failed = true;
        this.logger.warn('Retention sweep failed for ' + key + ': ' + (error instanceof Error ? error.message : 'unknown error'));
      }
    };
    try {
      await runner.connect();
      if (runner.connection.options.type === 'postgres') {
        const [lock] = await runner.query("SELECT pg_try_advisory_lock(hashtext(current_schema() || ':indnet-retention')) AS acquired");
        locked = Boolean(lock.acquired);
        if (!locked) return result;
      }
      await sweep('sessions', Session, { is_active: false, expires_at: LessThan(cutoff(7)) }, 'expires_at');
      await sweep('password_resets', PasswordReset, { expires_at: LessThan(cutoff(1)) }, 'expires_at');
      await sweep('email_verifications', EmailVerification, { expires_at: LessThan(cutoff(1)) }, 'expires_at');
      await sweep('delivery_logs', NotificationDeliveryLog, { created_at: LessThan(cutoff(90)) }, 'created_at');
      await sweep('delivery_jobs', NotificationDeliveryJob, {
        status: In(['sent', 'skipped', 'failed']), completed_at: LessThan(cutoff(90)),
      }, 'completed_at');
      // Never expire unacknowledged integration events.
      await sweep('integration_deliveries', IntegrationDelivery, { acknowledged_at: LessThan(cutoff(90)) }, 'acknowledged_at');
      try {
        result.deletions_applied = await this.privacyDeletion.applyScheduledDeletions(now);
      } catch (error) {
        failed = true;
        this.logger.warn('Account deletion apply sweep failed: ' + (error instanceof Error ? error.message : 'unknown error'));
      }
      try {
        result.accounts_purged = await this.privacyDeletion.purgeExpiredDeletedUsers(now);
      } catch (error) {
        failed = true;
        this.logger.warn('Account 180-day purge sweep failed: ' + (error instanceof Error ? error.message : 'unknown error'));
      }
      try {
        result.deletion_otps_pruned = await this.privacyDeletion.pruneStaleOtpRows(now);
      } catch (error) {
        failed = true;
        this.logger.warn('Stale deletion OTP sweep failed: ' + (error instanceof Error ? error.message : 'unknown error'));
      }
      try {
        result.reminders_sent = await this.privacyDeletion.sendLifecycleReminders(now);
      } catch (error) {
        failed = true;
        this.logger.warn('Account lifecycle reminder sweep failed: ' + (error instanceof Error ? error.message : 'unknown error'));
      }
      if (Object.values(result).some((count) => count > 0)) {
        this.logger.log('Retention sweep removed ' + JSON.stringify(result));
      }
      return result;
    } catch (error) {
      failed = true;
      this.logger.warn('Retention sweep unavailable: ' + (error instanceof Error ? error.message : 'unknown error'));
      return result;
    } finally {
      if (locked) {
        try { await runner.query("SELECT pg_advisory_unlock(hashtext(current_schema() || ':indnet-retention'))"); }
        catch (error) { failed = true; this.logger.error('Unable to release retention lock', error); }
      }
      try { await runner.release(); } catch (error) { failed = true; this.logger.error('Unable to release retention connection', error); }
      await finish(failed);
      this.running = false;
    }
  }
}
