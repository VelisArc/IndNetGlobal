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
 * The sweep runs once shortly after boot and then once a day. Timers are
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
  ) {}

  onModuleInit(): void {
    this.kickoff = setTimeout(() => void this.run(), 60_000);
    this.kickoff.unref?.();
    this.timer = setInterval(() => void this.run(), DAY_MS);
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
  }> {
    const result = { sessions: 0, password_resets: 0, email_verifications: 0, delivery_logs: 0, delivery_jobs: 0 };
    if (this.running) return result;
    this.running = true;
    const cutoff = (days: number) => new Date(now.getTime() - days * DAY_MS);
    const sweep = async (key: keyof typeof result, remove: () => Promise<{ affected?: number | null }>) => {
      try {
        result[key] = (await remove()).affected || 0;
      } catch (error) {
        this.logger.warn('Retention sweep failed for ' + key + ': ' + (error instanceof Error ? error.message : 'unknown error'));
      }
    };
    try {
      await sweep('sessions', () => this.sessionRepo.delete({ is_active: false, expires_at: LessThan(cutoff(7)) }));
      await sweep('password_resets', () => this.resetRepo.delete({ expires_at: LessThan(cutoff(1)) }));
      await sweep('email_verifications', () => this.verificationRepo.delete({ expires_at: LessThan(cutoff(1)) }));
      await sweep('delivery_logs', () => this.deliveryLogRepo.delete({ created_at: LessThan(cutoff(90)) }));
      await sweep('delivery_jobs', () => this.deliveryJobRepo.delete({
        status: In(['sent', 'skipped', 'failed']), completed_at: LessThan(cutoff(90)),
      }));
      if (Object.values(result).some((count) => count > 0)) {
        this.logger.log('Retention sweep removed ' + JSON.stringify(result));
      }
      return result;
    } finally {
      this.running = false;
    }
  }
}
