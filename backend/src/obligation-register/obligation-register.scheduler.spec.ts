import { ObligationRegisterScheduler } from './obligation-register.scheduler';

describe('ObligationRegisterScheduler', () => {
  const makeService = () => ({
    scanAllOrganizations: jest.fn(async () => ({ organizations: 2, affected: 3 })),
  });

  it('delegates the sweep to the tenant-wide service', async () => {
    const service = makeService();
    const scheduler = new ObligationRegisterScheduler(service as any);

    await expect(scheduler.sweepOverdueObligations()).resolves.toEqual({
      organizations: 2,
      affected: 3,
      skipped: false,
    });
    expect(service.scanAllOrganizations).toHaveBeenCalledTimes(1);
  });

  it('does not throw when the sweep fails', async () => {
    const service = makeService();
    service.scanAllOrganizations.mockImplementation(async () => {
      throw new Error('database unavailable');
    });
    const scheduler = new ObligationRegisterScheduler(service as any);

    await expect(scheduler.sweepOverdueObligations()).resolves.toEqual({
      organizations: 0,
      affected: 0,
      skipped: false,
    });
  });

  it('skips a tick that overlaps an in-flight sweep', async () => {
    const service = makeService();
    let release: (() => void) | undefined;
    service.scanAllOrganizations.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ organizations: 1, affected: 1 });
        }),
    );
    const scheduler = new ObligationRegisterScheduler(service as any);

    const first = scheduler.sweepOverdueObligations();
    await expect(scheduler.sweepOverdueObligations()).resolves.toEqual({
      organizations: 0,
      affected: 0,
      skipped: true,
    });
    release?.();
    await expect(first).resolves.toMatchObject({ organizations: 1, affected: 1 });
    expect(service.scanAllOrganizations).toHaveBeenCalledTimes(1);
  });
});
