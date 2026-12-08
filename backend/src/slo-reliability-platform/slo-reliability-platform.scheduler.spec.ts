import { SloReliabilityPlatformScheduler } from './slo-reliability-platform.scheduler';
import { SLOStatus } from './entities';

describe('SloReliabilityPlatformScheduler', () => {
  const makeQb = (rows: Array<{ organization_id: string }>) => {
    const qb: any = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue(rows),
    };
    return qb;
  };

  it('evaluates every organisation with active SLOs and aggregates counts', async () => {
    const qb = makeQb([
      { organization_id: 'org-1' },
      { organization_id: 'org-2' },
      { organization_id: 'org-1' },
    ]);
    const sloRepo: any = { createQueryBuilder: jest.fn(() => qb) };
    const sloService: any = {
      evaluateErrorBudgets: jest
        .fn()
        .mockResolvedValueOnce({
          evaluated: 3,
          at_risk: 1,
          exhausted: 1,
          decisions_raised: 1,
        })
        .mockResolvedValueOnce({
          evaluated: 2,
          at_risk: 0,
          exhausted: 0,
          decisions_raised: 0,
        }),
    };

    const scheduler = new SloReliabilityPlatformScheduler(sloRepo, sloService);
    const result = await scheduler.evaluateActiveErrorBudgets();

    expect(qb.where).toHaveBeenCalledWith('slo.status = :status', {
      status: SLOStatus.ACTIVE,
    });
    expect(sloService.evaluateErrorBudgets).toHaveBeenCalledTimes(2);
    expect(sloService.evaluateErrorBudgets).toHaveBeenNthCalledWith(1, 'org-1');
    expect(sloService.evaluateErrorBudgets).toHaveBeenNthCalledWith(2, 'org-2');
    expect(result).toEqual({
      organizations: 2,
      evaluated: 5,
      at_risk: 1,
      exhausted: 1,
      decisions_raised: 1,
      failed: 0,
    });
  });

  it('isolates per-tenant failures so remaining organisations still sweep', async () => {
    const qb = makeQb([
      { organization_id: 'org-bad' },
      { organization_id: 'org-ok' },
    ]);
    const sloRepo: any = { createQueryBuilder: jest.fn(() => qb) };
    const sloService: any = {
      evaluateErrorBudgets: jest
        .fn()
        .mockRejectedValueOnce(new Error('DB connection dropped'))
        .mockResolvedValueOnce({
          evaluated: 4,
          at_risk: 2,
          exhausted: 1,
          decisions_raised: 1,
        }),
    };

    const scheduler = new SloReliabilityPlatformScheduler(sloRepo, sloService);
    const result = await scheduler.evaluateActiveErrorBudgets();

    expect(result).toEqual({
      organizations: 2,
      evaluated: 4,
      at_risk: 2,
      exhausted: 1,
      decisions_raised: 1,
      failed: 1,
    });
  });

  it('handles empty organisation sets gracefully', async () => {
    const qb = makeQb([]);
    const sloRepo: any = { createQueryBuilder: jest.fn(() => qb) };
    const sloService: any = { evaluateErrorBudgets: jest.fn() };

    const scheduler = new SloReliabilityPlatformScheduler(sloRepo, sloService);
    const result = await scheduler.evaluateActiveErrorBudgets();

    expect(sloService.evaluateErrorBudgets).not.toHaveBeenCalled();
    expect(result).toEqual({
      organizations: 0,
      evaluated: 0,
      at_risk: 0,
      exhausted: 0,
      decisions_raised: 0,
      failed: 0,
    });
  });

  it('prevents overlapping sweeps via re-entrancy guard', async () => {
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const qb = makeQb([{ organization_id: 'org-1' }]);
    const sloRepo: any = { createQueryBuilder: jest.fn(() => qb) };
    const sloService: any = {
      evaluateErrorBudgets: jest.fn(async () => {
        await firstGate;
        return { evaluated: 1, at_risk: 0, exhausted: 0, decisions_raised: 0 };
      }),
    };

    const scheduler = new SloReliabilityPlatformScheduler(sloRepo, sloService);
    const first = scheduler.evaluateActiveErrorBudgets();
    const second = await scheduler.evaluateActiveErrorBudgets();

    expect(second).toEqual({
      organizations: 0,
      evaluated: 0,
      at_risk: 0,
      exhausted: 0,
      decisions_raised: 0,
      failed: 0,
    });

    releaseFirst();
    const firstResult = await first;
    expect(firstResult.evaluated).toBe(1);
    expect(sloService.evaluateErrorBudgets).toHaveBeenCalledTimes(1);
  });
});
