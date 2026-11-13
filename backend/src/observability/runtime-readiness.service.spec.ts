import { RuntimeReadinessService } from './runtime-readiness.service';

describe('runtime database readiness', () => {
  afterEach(() => jest.useRealTimers());
  it('shares one stalled query across callers and repeated timeout probes', async () => {
    jest.useFakeTimers();
    let complete: (result: unknown) => void;
    const query = jest.fn(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const service = new RuntimeReadinessService({ query } as any);
    const first = service.database();
    const second = service.database();
    await Promise.resolve();
    expect(query).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(4001);
    expect((await first).ok).toBe(false);
    expect((await second).ok).toBe(false);
    await jest.advanceTimersByTimeAsync(5000);
    expect((await service.database()).ok).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
    complete([]);
    await Promise.resolve();
  });
  it('marks a draining service unavailable without touching the database', async () => {
    const query = jest.fn();
    const service = new RuntimeReadinessService({ query } as any);
    service.onModuleDestroy();
    expect((await service.database()).ok).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
});
