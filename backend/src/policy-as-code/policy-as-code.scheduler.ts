import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PolicyException } from './entities';
import { PolicyAsCodeService } from './policy-as-code.service';

export interface PolicySweepResult {
  organizations: number;
  expired: number;
  failed: number;
}

/**
 * Periodically expires lapsed policy exceptions across every organisation with
 * active exceptions. Tenant-scoped and failure-isolated.
 */
@Injectable()
export class PolicyAsCodeScheduler {
  private readonly logger = new Logger(PolicyAsCodeScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(PolicyException)
    private readonly exceptionRepo: Repository<PolicyException>,
    private readonly policyService: PolicyAsCodeService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sweepExpiredExceptions(): Promise<PolicySweepResult> {
    const result: PolicySweepResult = { organizations: 0, expired: 0, failed: 0 };
    if (this.running) {
      this.logger.warn('Previous policy exception sweep is still running; skipping tick');
      return result;
    }
    this.running = true;

    try {
      const rows = await this.exceptionRepo
        .createQueryBuilder('ex')
        .select('DISTINCT ex.organization_id', 'organization_id')
        .where('ex.status = :status', { status: 'active' })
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
          const outcome = await this.policyService.expireExceptions(orgId);
          result.expired += outcome.expired ?? 0;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `Policy exception sweep failed for organisation ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `Policy exception sweep could not load organisations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
