import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { JobHealthService } from '../observability/job-health.service';
import { PaymentService } from '../payment/payment.service';

const HOUR_MS = 3_600_000;

/**
 * Generates due recurring invoices.
 *
 * `PaymentService.processRecurringInvoices()` existed but had no callers, so
 * schedules created via `POST /invoices/recurring` never produced an invoice.
 * This runner sweeps once shortly after boot and then hourly, mirroring the
 * retention sweep: timers are unref'd so tests and one-off CLI runs are not
 * kept alive, and a re-entrancy guard prevents overlapping sweeps on a slow
 * database.
 */
@Injectable()
export class RecurringInvoiceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecurringInvoiceService.name);
  private timer?: NodeJS.Timeout;
  private kickoff?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly paymentService: PaymentService, private readonly jobHealth: JobHealthService) {}

  onModuleInit(): void {
    this.kickoff = setTimeout(() => void this.run(), 90_000);
    this.kickoff.unref?.();
    this.timer = setInterval(() => void this.run(), HOUR_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.kickoff) clearTimeout(this.kickoff);
    if (this.timer) clearInterval(this.timer);
  }

  async run(): Promise<{ generated: number }> {
    if (this.running) return { generated: 0 };
    this.running = true;
    const finish = this.jobHealth.begin('recurring_invoices');
    try {
      const result = await this.paymentService.processRecurringInvoices();
      if (result.generated > 0) {
        this.logger.log(
          `Recurring invoice sweep generated ${result.generated} invoice(s).`,
        );
      }
      await finish();
      return result;
    } catch (error) {
      await finish(true);
      this.logger.warn(
        `Recurring invoice sweep failed: ${(error as Error)?.message || error}`,
      );
      return { generated: 0 };
    } finally {
      this.running = false;
    }
  }
}
