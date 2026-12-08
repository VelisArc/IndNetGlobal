import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DataContract } from './entities';
import { DataContractsService } from './data-contracts.service';

export interface DataContractSweepResult {
  organizations: number;
  checked: number;
  breached: number;
  failed: number;
}

@Injectable()
export class DataContractsScheduler {
  private readonly logger = new Logger(DataContractsScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(DataContract)
    private readonly contractRepo: Repository<DataContract>,
    private readonly contractsService: DataContractsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sweepFreshnessSlas(): Promise<DataContractSweepResult> {
    const result: DataContractSweepResult = {
      organizations: 0,
      checked: 0,
      breached: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn('Previous data contract SLA sweep is still running; skipping tick');
      return result;
    }
    this.running = true;

    try {
      const rows = await this.contractRepo
        .createQueryBuilder('dc')
        .select('DISTINCT dc.organization_id', 'organization_id')
        .where('dc.status = :status', { status: 'active' })
        .andWhere('dc.freshness_sla_minutes IS NOT NULL')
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
          const outcome = await this.contractsService.sweepFreshnessSlas(orgId);
          result.checked += outcome.checked;
          result.breached += outcome.breached;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `Data contract sweep failed for organisation ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `Data contract sweep could not load organisations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
