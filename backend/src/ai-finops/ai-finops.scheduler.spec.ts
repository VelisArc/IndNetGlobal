import { AiFinopsScheduler } from './ai-finops.scheduler';

describe('AiFinopsScheduler', () => {
  const makeRepo = (rows: Array<{ organization_id: string }>) => ({
    createQueryBuilder: jest.fn(() => {
      const query: any = {
        select: jest.fn(() => query),
        where: jest.fn(() => query),
        getRawMany: jest.fn(async () => rows),
      };
      return query;
    }),
  });

  const makeFinops = () => ({
    evaluateBudgets: jest.fn(async (_orgId: string) => ({
      evaluated: 1,
      raised: 1,
      breached: 0,
      budgets: [],
    })),
  });

  it('evaluates each distinct active organisation once and aggregates the outcome', async () => {
    const repo = makeRepo([
      { organization_id: 'org-1' },
      { organization_id: 'org-1' },
      { organization_id: 'org-2' },
    ]);
    const finops = makeFinops();
    const scheduler = new AiFinopsScheduler(repo as any, finops as any);

    const result = await scheduler.evaluateActiveBudgets();

    expect(result).toEqual({ organizations: 2, evaluated: 2, raised: 2, breached: 0, failed: 0 });
    expect(finops.evaluateBudgets).toHaveBeenCalledTimes(2);
    expect(finops.evaluateBudgets).toHaveBeenCalledWith('org-1');
    expect(finops.evaluateBudgets).toHaveBeenCalledWith('org-2');
  });

  it('isolates a failing organisation and still evaluates the others', async () => {
    const repo = makeRepo([{ organization_id: 'org-bad' }, { organization_id: 'org-ok' }]);
    const finops = makeFinops();
    finops.evaluateBudgets.mockImplementation(async (orgId: string) => {
      if (orgId === 'org-bad') throw new Error('database unavailable');
      return { evaluated: 1, raised: 0, breached: 1, budgets: [] };
    });
    const scheduler = new AiFinopsScheduler(repo as any, finops as any);

    const result = await scheduler.evaluateActiveBudgets();

    expect(result).toEqual({ organizations: 2, evaluated: 1, raised: 0, breached: 1, failed: 1 });
    expect(finops.evaluateBudgets).toHaveBeenCalledTimes(2);
  });

  it('keeps breached budgets in scope so they can recover in a later window', async () => {
    const repo = makeRepo([{ organization_id: 'org-1' }]);
    const finops = makeFinops();
    const scheduler = new AiFinopsScheduler(repo as any, finops as any);

    await scheduler.evaluateActiveBudgets();

    const query = (repo.createQueryBuilder as jest.Mock).mock.results[0].value;
    expect(query.where).toHaveBeenCalledWith('budget.status IN (:...statuses)', {
      statuses: ['active', 'breached'],
    });
  });

  it('returns a zeroed result when no organisation has an active budget', async () => {
    const repo = makeRepo([]);
    const finops = makeFinops();
    const scheduler = new AiFinopsScheduler(repo as any, finops as any);

    const result = await scheduler.evaluateActiveBudgets();

    expect(result).toEqual({ organizations: 0, evaluated: 0, raised: 0, breached: 0, failed: 0 });
    expect(finops.evaluateBudgets).not.toHaveBeenCalled();
  });

  it('skips an overlapping sweep instead of evaluating twice', async () => {
    const repo = makeRepo([{ organization_id: 'org-1' }]);
    const finops = makeFinops();
    let release: (() => void) | undefined;
    finops.evaluateBudgets.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ evaluated: 1, raised: 0, breached: 0, budgets: [] });
        }),
    );
    const scheduler = new AiFinopsScheduler(repo as any, finops as any);

    const first = scheduler.evaluateActiveBudgets();
    const overlapping = await scheduler.evaluateActiveBudgets();

    expect(overlapping).toEqual({ organizations: 0, evaluated: 0, raised: 0, breached: 0, failed: 0 });
    release?.();
    await expect(first).resolves.toMatchObject({ organizations: 1, evaluated: 1 });
    expect(finops.evaluateBudgets).toHaveBeenCalledTimes(1);
  });
});
