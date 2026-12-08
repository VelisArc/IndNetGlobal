import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ObligationRegisterService } from './obligation-register.service';

export interface ObligationSweepResult {
  organizations: number;
  affected: number;
  skipped: boolean;
}

/**
 * Runs the tenant-wide overdue sweep so deadlines are enforced without an
 * operator having to call the administrative endpoint. A re-entrancy guard
 * prevents overlapping cron ticks from recording duplicate breaches.
 */
@Injectable()
export class ObligationRegisterScheduler {
  private readonly logger = new Logger(ObligationRegisterScheduler.name);
  private running = false;

  constructor(private readonly service: ObligationRegisterService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sweepOverdueObligations(): Promise<ObligationSweepResult> {
    if (this.running) {
      this.logger.warn('Previous obligation sweep is still running; skipping this tick');
      return { organizations: 0, affected: 0, skipped: true };
    }
    this.running = true;

    try {
      const result = await this.service.scanAllOrganizations();
      return {
        organizations: result?.organizations ?? 0,
        affected: result?.affected ?? 0,
        skipped: false,
      };
    } catch (error) {
      this.logger.error(
        `Obligation sweep failed: ${error instanceof Error ? error.stack : String(error)}`,
      );
      return { organizations: 0, affected: 0, skipped: false };
    } finally {
      this.running = false;
    }
  }
}
