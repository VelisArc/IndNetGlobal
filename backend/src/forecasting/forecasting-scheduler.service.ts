import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ForecastingPolicy } from './entities/forecasting-policy.entity';
import { ForecastingService } from './forecasting.service';

const SWEEP_INTERVAL_MS = 12 * 60 * 60 * 1000;
const KICKOFF_MS = 5 * 60 * 1000;

/**
 * Periodic demand-forecast sweep across every organization with a policy row.
 *
 * The sweep is idempotent: it supersedes previous forecasts and expires prior
 * pending recommendations, so a late or repeated run never double-books a
 * purchase order. Timers are unref'd so tests and CLI runs exit cleanly, and a
 * re-entrancy guard prevents overlapping sweeps on a slow database.
 */
@Injectable()
export class ForecastingSchedulerService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ForecastingSchedulerService.name);
  private timer?: NodeJS.Timeout;
  private kickoff?: NodeJS.Timeout;
  private running = false;

  constructor(
    @InjectRepository(ForecastingPolicy)
    private readonly policyRepo: Repository<ForecastingPolicy>,
    private readonly forecastingService: ForecastingService,
  ) {}

  onModuleInit(): void {
    this.kickoff = setTimeout(() => void this.run(), KICKOFF_MS);
    this.kickoff.unref?.();
    this.timer = setInterval(() => void this.run(), SWEEP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.kickoff) clearTimeout(this.kickoff);
    if (this.timer) clearInterval(this.timer);
  }

  async run(): Promise<{ organizations: number; recommendations: number }> {
    if (this.running) return { organizations: 0, recommendations: 0 };
    this.running = true;
    try {
      const policies = await this.policyRepo.find({
        where: { paused: false },
        select: ['organization_id'],
      });
      let recommendations = 0;
      for (const policy of policies) {
        try {
          const result = await this.forecastingService.runForecastSweep(
            policy.organization_id,
          );
          recommendations += result.recommendations.length;
        } catch (error) {
          this.logger.warn(
            `Forecast sweep failed for org ${policy.organization_id}: ${
              (error as Error)?.message || error
            }`,
          );
        }
      }
      return { organizations: policies.length, recommendations };
    } finally {
      this.running = false;
    }
  }
}