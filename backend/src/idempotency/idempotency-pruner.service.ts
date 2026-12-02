import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IdempotencyService } from './idempotency.service';

/**
 * Removes idempotency receipts whose retention has elapsed.
 *
 * The sweep runs hourly and deletes a bounded batch per tick, so a large
 * backlog is drained over several ticks instead of locking the table. A
 * failure is logged and swallowed: a pruning problem must never take the
 * application down.
 */
@Injectable()
export class IdempotencyPrunerService {
  private readonly logger = new Logger(IdempotencyPrunerService.name);

  constructor(private readonly idempotency: IdempotencyService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async prune(): Promise<void> {
    try {
      const { deleted } = await this.idempotency.prune(500);
      if (deleted > 0) {
        this.logger.log(`Pruned ${deleted} expired idempotency receipts`);
      }
    } catch (error: any) {
      this.logger.error(
        `Could not prune expired idempotency receipts: ${error?.message || error}`,
      );
    }
  }
}
