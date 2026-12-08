import { DataContractsScheduler } from './data-contracts.scheduler';

describe('DataContractsScheduler', () => {
  const makeRepo = (rows: Array<{ organization_id: string }>) => ({
    createQueryBuilder: jest.fn(() => {
      const q: any = {
        select: jest.fn(() => q),
        where: jest.fn(() => q),
        andWhere: jest.fn(() => q),
        getRawMany: jest.fn(async () => rows),
      };
      return q;
    }),
  });

  it('sweeps freshness SLAs per organization and isolates tenant errors', async () => {
    const repo = makeRepo([
      { organization_id: 'org-1' },
      { organization_id: 'org-bad' },
    ]);
    const svc = {
      sweepFreshnessSlas: jest.fn(async (orgId: string) => {
        if (orgId === 'org-bad') throw new Error('timeout');
        return { checked: 4, breached: 1 };
      }),
    };
    const scheduler = new DataContractsScheduler(repo as any, svc as any);
    const res = await scheduler.sweepFreshnessSlas();

    expect(res).toEqual({
      organizations: 2,
      checked: 4,
      breached: 1,
      failed: 1,
    });
    expect(svc.sweepFreshnessSlas).toHaveBeenCalledTimes(2);
  });
});
