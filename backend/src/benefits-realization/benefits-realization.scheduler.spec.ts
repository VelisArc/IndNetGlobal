import { BenefitsRealizationScheduler } from './benefits-realization.scheduler';

describe('BenefitsRealizationScheduler', () => {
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

  it('sweeps portfolio slippage per organization and isolates errors', async () => {
    const repo = makeRepo([
      { organization_id: 'org-1' },
      { organization_id: 'org-1' },
      { organization_id: 'org-bad' },
    ]);
    const svc = {
      sweepPortfolioSlippage: jest.fn(async (orgId: string) => {
        if (orgId === 'org-bad') throw new Error('unavailable');
        return { scanned: 5, slipped_milestones: 2, flagged_at_risk: 1 };
      }),
    };

    const scheduler = new BenefitsRealizationScheduler(repo as any, svc as any);
    const res = await scheduler.sweepSlippage();

    expect(res).toEqual({
      organizations: 2,
      scanned: 5,
      slipped_milestones: 2,
      flagged_at_risk: 1,
      failed: 1,
    });
    expect(svc.sweepPortfolioSlippage).toHaveBeenCalledTimes(2);
  });
});
