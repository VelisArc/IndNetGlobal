import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CalibrationService } from './calibration.service';
import { CalInstrument } from './entities';

export interface CalibrationSweepResult {
  organizations: number;
  overdue: number;
  due_soon: number;
  failed: number;
}

/**
 * Periodically scans active instruments across all tenants for overdue or
 * due-soon calibrations, dispatching notifications and webhooks per tenant.
 */
@Injectable()
export class CalibrationScheduler {
  private readonly logger = new Logger(CalibrationScheduler.name);
  private running = false;

  constructor(
    @InjectRepository(CalInstrument)
    private readonly instrumentRepo: Repository<CalInstrument>,
    private readonly calibrationService: CalibrationService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async scanAllOrganizations(): Promise<CalibrationSweepResult> {
    const result: CalibrationSweepResult = {
      organizations: 0,
      overdue: 0,
      due_soon: 0,
      failed: 0,
    };
    if (this.running) {
      this.logger.warn(
        'Previous calibration due-date sweep is still running; skipping tick',
      );
      return result;
    }
    this.running = true;

    try {
      const rows = await this.instrumentRepo
        .createQueryBuilder('inst')
        .select('DISTINCT inst.organization_id', 'organization_id')
        .where('inst.status = :status', { status: 'active' })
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
          const outcome = await this.calibrationService.scanOverdueForOrg(orgId);
          result.overdue += outcome.overdue;
          result.due_soon += outcome.due_soon;
        } catch (err) {
          result.failed += 1;
          this.logger.warn(
            `Calibration sweep failed for organization ${orgId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    } catch (err) {
      result.failed += 1;
      this.logger.error(
        `Calibration sweep could not load active organizations: ${
          err instanceof Error ? err.stack : String(err)
        }`,
      );
    } finally {
      this.running = false;
    }

    return result;
  }
}
