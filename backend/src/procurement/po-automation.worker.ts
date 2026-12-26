import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JobHealthService } from '../observability/job-health.service';
import { PoAutomationService } from './po-automation.service';

@Injectable()
export class PoAutomationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PoAutomationWorker.name);
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  private stopping = false;

  constructor(private readonly automation: PoAutomationService, private readonly health: JobHealthService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.run().catch(() =>
      this.logger.error('Purchase order automation health reporting failed')), 30_000);
    this.timer.unref();
  }

  async onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    await this.active;
  }

  run(): Promise<void> {
    if (this.stopping || this.active) return this.active ?? Promise.resolve();
    const work = this.sweep();
    this.active = work;
    void work.finally(() => { if (this.active === work) this.active = undefined; }).catch(() => undefined);
    return work;
  }

  private async sweep() {
    const finish = this.health.begin('po_automation');
    let failed = false;
    try { failed = !await this.automation.sweep(); }
    catch { failed = true; this.logger.error('Purchase order automation sweep failed'); }
    finally { await finish(failed); }
  }
}
