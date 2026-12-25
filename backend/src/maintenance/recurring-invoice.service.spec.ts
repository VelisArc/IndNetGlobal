import { JobHealthService } from '../observability/job-health.service';
import { RecurringInvoiceService } from './recurring-invoice.service';

describe('RecurringInvoiceService', () => {
  it('generates due invoices through the payment service', async () => {
    const payment = {
      processRecurringInvoices: jest.fn().mockResolvedValue({ generated: 2 }),
    };
    const service = new RecurringInvoiceService(payment as any, new JobHealthService());
    await expect(service.run()).resolves.toEqual({ generated: 2 });
    expect(payment.processRecurringInvoices).toHaveBeenCalledTimes(1);
  });

  it('does not overlap sweeps on a slow database', async () => {
    let resolveFirst: (value: { generated: number }) => void = () => {};
    const payment = {
      processRecurringInvoices: jest.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      ),
    };
    const service = new RecurringInvoiceService(payment as any, new JobHealthService());
    const first = service.run();
    await expect(service.run()).resolves.toEqual({ generated: 0 });
    resolveFirst({ generated: 1 });
    await expect(first).resolves.toEqual({ generated: 1 });
    expect(payment.processRecurringInvoices).toHaveBeenCalledTimes(1);
  });

  it('swallows sweep errors so the timer keeps running', async () => {
    const payment = {
      processRecurringInvoices: jest
        .fn()
        .mockRejectedValue(new Error('database down')),
    };
    const service = new RecurringInvoiceService(payment as any, new JobHealthService());
    await expect(service.run()).resolves.toEqual({ generated: 0 });
  });

  it('starts and stops its timers cleanly', () => {
    const payment = { processRecurringInvoices: jest.fn() };
    const service = new RecurringInvoiceService(payment as any, new JobHealthService());
    service.onModuleInit();
    service.onModuleDestroy();
  });
});
