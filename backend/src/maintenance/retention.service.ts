import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { Session } from '../auth/entities/session.entity';
import { PasswordReset } from '../auth/entities/password-reset.entity';
import { EmailVerification } from '../auth/entities/email-verification.entity';
import { NotificationDeliveryLog } from '../notifications/entities/notification-delivery-log.entity';

const DAY_MS = 86_400_000;

/**
 * Removes short-lived rows that would otherwise grow forever on a small
 * self-hosted database. Every window is deliberately conservative:
 *
 *  - sessions: inactive *and* expired for more than 7 days,
 *  - password resets: expired for more than 1 day,
 *  - email verifications: expired for more than 1 day,
 *  - delivery logs: older than 90 days (audit_logs are never pruned).
 *
 * The sweep runs once shortly after boot and then once a day. Timers are
 * unref'd so tests and one-off CLI runs are not kept alive by them.
 */
@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  private timer?: NodeJS.Timeout;
  private kickoff?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(PasswordReset)
    private readonly resetRepo: Repository<PasswordReset>,
    @InjectRepository(EmailVerification)
    private readonly verificationRepo: Repository<EmailVerification>,
    @InjectRepository(NotificationDeliveryLog)
    private readonly deliveryLogRepo: Repository<NotificationDeliveryLog>,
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
  }> {
    const cutoff = (days: number) => new Date(now.getTime() - days * DAY_MS);
    const result = {
      sessions: 0,
      password_resets: 0,
      email_verifications: 0,
      delivery_logs: 0,
    };

    try {
      result.sessions =
        (
          await this.sessionRepo.delete({
            is_active: false,
            expires_at: LessThan(cutoff(7)),
          })
        ).affected || 0;
      result.password_resets =
        (await this.resetRepo.delete({ expires_at: LessThan(cutoff(1)) }))
          .affected || 0;
      result.email_verifications =
        (
          await this.verificationRepo.delete({
            expires_at: LessThan(cutoff(1)),
          })
        ).affected || 0;
      result.delivery_logs =
        (
          await this.deliveryLogRepo.delete({
            created_at: LessThan(cutoff(90)),
          })
        ).affected || 0;
    } catch (err) {
      this.logger.warn(
        `Retention sweep failed: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
      return result;
    }

    const removed =
      result.sessions +
      result.password_resets +
      result.email_verifications +
      result.delivery_logs;
    if (removed > 0) {
      this.logger.log(
        `Retention sweep removed sessions=${result.sessions} resets=${result.password_resets} verifications=${result.email_verifications} delivery_logs=${result.delivery_logs}`,
      );
    }
    return result;
  }
}
