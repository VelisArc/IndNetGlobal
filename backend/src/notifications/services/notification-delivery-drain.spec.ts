import { NotificationDeliveryWorker } from './notification-delivery-worker.service';

describe('notification worker shutdown', () => {
  const empty = { claimed: 0, sent: 0, skipped: 0, retried: 0, failed: 0 };
  const worker = () => new NotificationDeliveryWorker({} as any, {} as any, {} as any, {} as any, {} as any);

  it('waits for the current sweep and refuses new work after shutdown starts', async () => {
    const instance = worker();
    let finish!: (value: typeof empty) => void;
    const sweep = new Promise<typeof empty>(resolve => { finish = resolve; });
    const execute = jest.spyOn(instance as any, 'executeSweep').mockReturnValue(sweep);
    const running = instance.run();
    const shutdown = instance.onModuleDestroy();
    await expect(instance.run()).resolves.toEqual(empty);
    expect(execute).toHaveBeenCalledTimes(1);
    finish(empty);
    await running;
    await shutdown;
  });

  it('bounds the drain if a provider does not respond', async () => {
    jest.useFakeTimers();
    try {
      const instance = worker();
      jest.spyOn(instance as any, 'executeSweep').mockReturnValue(new Promise(() => {}));
      void instance.run();
      const shutdown = instance.onModuleDestroy();
      jest.advanceTimersByTime(15_000);
      await shutdown;
    } finally { jest.useRealTimers(); }
  });
});
