import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SLOStatus, ServiceLevelObjective } from '../entities';
import { SloReliabilityPlatformService } from './slo-reliability-platform.service';

export interface SloSweepResult {
  organizations: number;
  evaluated: number;
  at_risk: number;
  exhausted: number;
  failed: number;
}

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
  async evaluateAllOrganizations(): Promise<SloSweepResult> {
    const result: SloSweepResult = {
      organizations: 0,
      evaluated: 0,
      at_risk: 0,
      exhausted: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn('Previous SLO error-budget sweep still running; skipping tick');
      return result;
    }
    this.running = true;

    try {
      const rows = await this.sloRepo
        .createQueryBuilder('slo')
        .select('DISTINCT slo.organization_id', 'organization_id')
        .where('slo.status = :status', { status: SLOStatus.ACTIVE })
        .getRawMany<{ organization_id: string }>();

      const orgIds = Array.from(
        new Set(
          (rows ?? [])
            .map((r) => r.organization_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      );
      result.organizations = orgIds.length;

      for (const orgId of orgIds) {
        try {
          const outcome = await this.sloService.evaluateErrorBudgets(orgId);
          result.evaluated += outcome.evaluated;
          result.at_risk += outcome.at_risk;
          result.exhausted += outcome.exhausted;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `SLO sweep failed for org ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `SLO sweep could not load active organizations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
