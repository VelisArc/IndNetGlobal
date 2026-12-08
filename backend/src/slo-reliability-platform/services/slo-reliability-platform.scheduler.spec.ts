import { SloReliabilityPlatformScheduler } from './slo-reliability-platform.scheduler';

describe('SloReliabilityPlatformScheduler', () => {
  it('aggregates error-budget sweeps across organizations and isolates failures', async () => {
    const sloRepo = {
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawMany: jest
          .fn()
          .mockResolvedValue([
            { organization_id: 'org-1' },
            { organization_id: 'org-2' },
          ]),
      })),
    };
    const sloService = {
      evaluateErrorBudgets: jest
        .fn()
        .mockResolvedValueOnce({ evaluated: 4, at_risk: 1, exhausted: 1 })
        .mockRejectedValueOnce(new Error('timeout')),
    };

    const scheduler = new SloReliabilityPlatformScheduler(
      sloRepo as any,
      sloService as any,
    );
    const res = await scheduler.evaluateAllOrganizations();
    expect(res).toEqual({
      organizations: 2,
      evaluated: 4,
      at_risk: 1,
      exhausted: 1,
      failed: 1,
    });
  });
});
