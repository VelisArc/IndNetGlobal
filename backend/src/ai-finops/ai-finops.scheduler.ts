import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AiBudget } from './entities';
import { AiFinopsService } from './ai-finops.service';

export interface BudgetSweepResult {
  organizations: number;
  evaluated: number;
  raised: number;
  breached: number;
  failed: number;
}

/**
 * Periodically evaluates every organisation that owns an active AI budget.
 *
 * Evaluation is tenant scoped and isolated per organisation: a failure in one
 * workspace never prevents the remaining workspaces from being evaluated.
 * The overlap guard keeps two cron ticks from running the same sweep twice.
 */
@Injectable()
export class AiFinopsScheduler {
  private readonly logger = new Logger(AiFinopsScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(AiBudget)
    private readonly budgetRepo: Repository<AiBudget>,
    private readonly finops: AiFinopsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async evaluateActiveBudgets(): Promise<BudgetSweepResult> {
    const result: BudgetSweepResult = {
      organizations: 0,
      evaluated: 0,
      raised: 0,
      breached: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn('Previous AI budget sweep is still running; skipping this tick');
      return result;
    }
    this.running = true;

    try {
      const rows = await this.budgetRepo
        .createQueryBuilder('budget')
        .select('DISTINCT budget.organization_id', 'organization_id')
        .where('budget.status IN (:...statuses)', { statuses: ['active', 'breached'] })
        .getRawMany<{ organization_id: string }>();

      const organizationIds = Array.from(
        new Set((rows ?? []).map((row) => row.organization_id).filter((id) => typeof id === 'string')),
      );
      result.organizations = organizationIds.length;

      for (const organizationId of organizationIds) {
        try {
          const outcome = await this.finops.evaluateBudgets(organizationId);
          result.evaluated += outcome.evaluated ?? 0;
          result.raised += outcome.raised ?? 0;
          result.breached += outcome.breached ?? 0;
        } catch (error) {
          result.failed += 1;
          this.logger.warn(
            `AI budget sweep failed for organisation ${organizationId}: ${
              error instanceof Error ? error.message : 'unknown error'
            }`,
          );
        }
      }
    } catch (error) {
      result.failed += 1;
      this.logger.error(
        `AI budget sweep could not load active organisations: ${
          error instanceof Error ? error.stack : String(error)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
