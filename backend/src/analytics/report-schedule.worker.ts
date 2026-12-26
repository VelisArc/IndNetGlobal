import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JobHealthService } from '../observability/job-health.service';
import { ReportSchedule } from './entities/report-schedule.entity';
import { ReportScheduleService } from './report-schedule.service';

@Injectable()
export class ReportScheduleWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportScheduleWorker.name);
  private timer?: NodeJS.Timeout;
  private inFlight?: Promise<void>;
  private stopping = false;

  constructor(private readonly db: DataSource, private readonly schedules: ReportScheduleService,
    private readonly health: JobHealthService) {}

  onModuleInit() {
    if (process.env.REPORT_SCHEDULES_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run().catch(() => this.logger.error('Report schedule sweep failed')), 60000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    await this.inFlight?.catch(() => undefined);
  }

  run(): Promise<void> {
    if (this.stopping || this.inFlight) return Promise.resolve();
    const work = this.sweep();
    this.inFlight = work;
    void work.finally(() => { if (this.inFlight === work) this.inFlight = undefined; }).catch(() => undefined);
    return work;
  }

  private async sweep() {
    const finish = this.health.begin('report_schedules');
    let failed = false;
    try {
      const now = new Date();
      const due = await this.db.getRepository(ReportSchedule).createQueryBuilder('s')
        .where('s.enabled = :enabled AND s.archived = :archived AND s.next_due_at <= :now',
          { enabled: true, archived: false, now })
        .andWhere('(s.retry_after IS NULL OR s.retry_after <= :now)')
        .orderBy('s.next_due_at', 'ASC').addOrderBy('s.id', 'ASC').take(25).getMany();
      for (const schedule of due) {
        if (this.stopping) break;
        try { await this.schedules.generate(schedule, now); }
        catch {
          failed = true;
          this.logger.error(`Report schedule ${schedule.id} failed`);
          try { await this.schedules.failure(schedule, now); }
          catch { this.logger.error(`Could not defer report schedule ${schedule.id}`); }
        }
      }
    } catch {
      failed = true;
      this.logger.error('Could not load report schedules');
    } finally { await finish(failed); }
  }
}
