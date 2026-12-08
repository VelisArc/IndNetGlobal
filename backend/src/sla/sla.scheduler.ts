import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SlaTicket } from './entities/sla-ticket.entity';
import { SlaService } from './sla.service';

export interface SlaSweepResult {
  organizations: number;
  scanned: number;
  breached: number;
  at_risk: number;
  failed: number;
}

@Injectable()
export class SlaScheduler {
  private readonly logger = new Logger(SlaScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(SlaTicket)
    private readonly ticketRepo: Repository<SlaTicket>,
    private readonly slaService: SlaService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scanAllOrganizations(): Promise<SlaSweepResult> {
    const result: SlaSweepResult = {
      organizations: 0,
      scanned: 0,
      breached: 0,
      at_risk: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn('Previous SLA breach sweep still running; skipping tick');
      return result;
    }
    this.running = true;

    try {
      const rows = await this.ticketRepo
        .createQueryBuilder('t')
        .select('DISTINCT t.organization_id', 'organization_id')
        .where('t.status IN (:...statuses)', { statuses: ['open', 'in_progress'] })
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
          const outcome = await this.slaService.scanBreachesForOrg(orgId);
          result.scanned += outcome.scanned;
          result.breached += outcome.breached;
          result.at_risk += outcome.at_risk;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `SLA sweep failed for org ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `SLA sweep could not load active organizations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
