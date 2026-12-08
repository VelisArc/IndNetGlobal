import { PolicyAsCodeScheduler } from './policy-as-code.scheduler';

describe('PolicyAsCodeScheduler', () => {
  const makeRepo = (rows: Array<{ organization_id: string }>) => ({
    createQueryBuilder: jest.fn(() => {
      const q: any = {
        select: jest.fn(() => q),
        where: jest.fn(() => q),
        getRawMany: jest.fn(async () => rows),
      };
      return q;
    }),
  });

  it('expires lapsed exceptions per organization and isolates failures', async () => {
    const repo = makeRepo([
      { organization_id: 'org-1' },
      { organization_id: 'org-1' },
      { organization_id: 'org-bad' },
    ]);
    const svc = {
      expireExceptions: jest.fn(async (orgId: string) => {
        if (orgId === 'org-bad') throw new Error('db down');
        return { expired: 2 };
      }),
    };

    const scheduler = new PolicyAsCodeScheduler(repo as any, svc as any);
    const res = await scheduler.sweepExpiredExceptions();

    expect(res).toEqual({ organizations: 2, expired: 2, failed: 1 });
    expect(svc.expireExceptions).toHaveBeenCalledTimes(2);
  });

  it('prevents overlapping sweeps', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const repo = makeRepo([{ organization_id: 'org-1' }]);
    const svc = {
      expireExceptions: jest.fn(async () => {
        await gate;
        return { expired: 1 };
      }),
    };

    const scheduler = new PolicyAsCodeScheduler(repo as any, svc as any);
    const first = scheduler.sweepExpiredExceptions();
    await Promise.resolve();
    const second = await scheduler.sweepExpiredExceptions();

    expect(second).toEqual({ organizations: 0, expired: 0, failed: 0 });
    release();
    expect(await first).toEqual({ organizations: 1, expired: 1, failed: 0 });
  });
});
