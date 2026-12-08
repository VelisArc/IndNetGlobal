import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ContractRenewalService } from './contract-renewal.service';
import { ContractRenewal } from './entities';

export interface ContractRenewalSweepResult {
  organizations: number;
  scanned: number;
  alertsCreated: number;
  autoRenewed: number;
  failed: number;
}

@Injectable()
export class ContractRenewalScheduler {
  private readonly logger = new Logger(ContractRenewalScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(ContractRenewal)
    private readonly renewalRepo: Repository<ContractRenewal>,
    private readonly renewalService: ContractRenewalService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async scanAllOrganizations(): Promise<ContractRenewalSweepResult> {
    const result: ContractRenewalSweepResult = {
      organizations: 0,
      scanned: 0,
      alertsCreated: 0,
      autoRenewed: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn(
        'Previous contract renewal expiry sweep still running; skipping tick',
      );
      return result;
    }
    this.running = true;

    try {
      const rows = await this.renewalRepo
        .createQueryBuilder('cr')
        .select('DISTINCT cr.organization_id', 'organization_id')
        .where('cr.renewal_status NOT IN (:...closed)', {
          closed: ['renewed', 'auto_renewed', 'cancelled', 'expired'],
        })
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
          const outcome = await this.renewalService.scanExpiringContracts(orgId, 90);
          result.scanned += outcome.scanned;
          result.alertsCreated += outcome.alertsCreated;
          result.autoRenewed += outcome.autoRenewed;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `Contract renewal sweep failed for org ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `Contract renewal sweep could not load organizations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
