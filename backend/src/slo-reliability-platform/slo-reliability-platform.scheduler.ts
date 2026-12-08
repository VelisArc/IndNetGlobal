import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { SLOStatus, ServiceLevelObjective } from './entities';
import { SloReliabilityPlatformService } from './services/slo-reliability-platform.service';

export interface SloSweepResult {
  organizations: number;
  evaluated: number;
  at_risk: number;
  exhausted: number;
  decisions_raised: number;
  failed: number;
}

/**
 * Periodically evaluates active SLO error budgets across every tenant.
 *
 * Evaluation is tenant-scoped and failure-isolated per organisation so one
 * workspace failing cannot halt sweeps for the remaining workspaces. An
 * overlap guard keeps consecutive cron ticks from running concurrently.
 */
@Injectable()
export class SloReliabilityPlatformScheduler {
  private readonly logger = new Logger(SloReliabilityPlatformScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(ServiceLevelObjective)
    private readonly sloRepo: Repository<ServiceLevelObjective>,
    private readonly sloService: SloReliabilityPlatformService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async evaluateActiveErrorBudgets(): Promise<SloSweepResult> {
    const result: SloSweepResult = {
      organizations: 0,
      evaluated: 0,
      at_risk: 0,
      exhausted: 0,
      decisions_raised: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn(
        'Previous SLO error-budget sweep is still running; skipping this tick',
      );
      return result;
    }
    this.running = true;

    try {
      const rows = await this.sloRepo
        .createQueryBuilder('slo')
        .select('DISTINCT slo.organization_id', 'organization_id')
        .where('slo.status = :status', { status: SLOStatus.ACTIVE })
        .getRawMany<{ organization_id: string }>();

      const organizationIds = Array.from(
        new Set(
          (rows ?? [])
            .map((row) => row.organization_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      );
      result.organizations = organizationIds.length;

      for (const organizationId of organizationIds) {
        try {
          const outcome = await this.sloService.evaluateErrorBudgets(organizationId);
          result.evaluated += outcome.evaluated ?? 0;
          result.at_risk += outcome.at_risk ?? 0;
          result.exhausted += outcome.exhausted ?? 0;
          result.decisions_raised += outcome.decisions_raised ?? 0;
        } catch (error) {
          result.failed += 1;
          this.logger.warn(
            `SLO error-budget sweep failed for organisation ${organizationId}: ${
              error instanceof Error ? error.message : 'unknown error'
            }`,
          );
        }
      }
    } catch (error) {
      result.failed += 1;
      this.logger.error(
        `SLO error-budget sweep could not load active organisations: ${
          error instanceof Error ? error.stack : String(error)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
