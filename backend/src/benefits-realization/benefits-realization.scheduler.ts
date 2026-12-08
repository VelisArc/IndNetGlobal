import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BenefitInitiative } from './entities';
import { BenefitsRealizationService } from './benefits-realization.service';

export interface BenefitsSweepResult {
  organizations: number;
  scanned: number;
  slipped_milestones: number;
  flagged_at_risk: number;
  failed: number;
}

@Injectable()
export class BenefitsRealizationScheduler {
  private readonly logger = new Logger(BenefitsRealizationScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(BenefitInitiative)
    private readonly initiativeRepo: Repository<BenefitInitiative>,
    private readonly benefitsService: BenefitsRealizationService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sweepSlippage(): Promise<BenefitsSweepResult> {
    const result: BenefitsSweepResult = {
      organizations: 0,
      scanned: 0,
      slipped_milestones: 0,
      flagged_at_risk: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn('Previous benefits slippage sweep is still running; skipping tick');
      return result;
    }
    this.running = true;

    try {
      const rows = await this.initiativeRepo
        .createQueryBuilder('bi')
        .select('DISTINCT bi.organization_id', 'organization_id')
        .where('bi.status IN (:...statuses)', { statuses: ['planned', 'active', 'at_risk'] })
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
          const outcome = await this.benefitsService.sweepPortfolioSlippage(orgId);
          result.scanned += outcome.scanned;
          result.slipped_milestones += outcome.slipped_milestones;
          result.flagged_at_risk += outcome.flagged_at_risk;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `Benefits slippage sweep failed for organisation ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `Benefits slippage sweep could not load organisations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
