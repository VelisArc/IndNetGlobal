import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JobHealthService } from '../observability/job-health.service';
import { OperationSchedule } from './entities/operation-schedule.entity';
import { OperationScheduleService } from './operation-schedule.service';

@Injectable()
export class OperationScheduleWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OperationScheduleWorker.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: DataSource, private readonly schedules: OperationScheduleService,
    private readonly health: JobHealthService) {}

  onModuleInit() {
    if (process.env.OPERATIONS_SCHEDULES_ENABLED === 'false') return;
    this.timer = setInterval(() => void this.run(), 60000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async run() {
    if (this.running) return;
    this.running = true;
    const finish = this.health.begin('operations_schedules');
    let failed = false;
    try {
      const now = new Date();
      const due = await this.db.getRepository(OperationSchedule).createQueryBuilder('s')
        .where('s.enabled = :enabled AND s.next_due_at <= :now', { enabled: true, now })
        .andWhere('(s.retry_after IS NULL OR s.retry_after <= :now)')
        .orderBy('s.next_due_at', 'ASC').addOrderBy('s.id', 'ASC').take(100).getMany();
      for (const schedule of due) {
        try { await this.schedules.generate(schedule.id, schedule.organization_id, now); }
        catch {
          failed = true;
          this.logger.error(`Generation failed for schedule ${schedule.id}`);
          try { await this.schedules.recordFailure(schedule.id, schedule.organization_id, schedule.version, schedule.failure_count, now); }
          catch { this.logger.error(`Could not defer schedule ${schedule.id}`); }
        }
      }
    } catch {
      failed = true;
      this.logger.error('Could not load due operations schedules');
    } finally { await finish(failed); this.running = false; }
  }
}
