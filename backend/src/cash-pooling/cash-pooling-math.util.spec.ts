import {
  aggregateLiquidityByCurrency,
  buildSweepCandidates,
  computePoolTargetGap,
  computeSweepAmount,
  confidenceByHorizon,
  nonNegative,
  projectForecast,
  round2,
  shouldSweepHeader,
} from './cash-pooling-math.util';

const header = {
  id: 'h1',
  poolId: 'p1',
  accountRole: 'header' as const,
  currency: 'INR',
  currentBalance: 500000,
  targetBalance: 100000,
  availableBalance: 500000,
};

const participantAbove = {
  id: 'pa1',
  poolId: 'p1',
  accountRole: 'participant' as const,
  currency: 'INR',
  currentBalance: 200000,
  targetBalance: 100000,
  availableBalance: 200000,
};

const participantBelow = {
  id: 'pb1',
  poolId: 'p1',
  accountRole: 'participant' as const,
  currency: 'INR',
  currentBalance: 20000,
  targetBalance: 100000,
  availableBalance: 20000,
};

const pool = {
  id: 'p1',
  poolType: 'physical' as const,
  baseCurrency: 'INR',
  targetBalance: 100000,
  minimumBalance: 50000,
  maximumBalance: 1000000,
  sweepThreshold: 10000,
  autoSweep: true,
  status: 'active' as const,
};

describe('cash-pooling math', () => {
  describe('round2 / nonNegative', () => {
    it('rounds to two decimals', () => {
      expect(round2(10.005)).toBe(10.01);
      expect(round2(10.004)).toBe(10);
    });

    it('clamps negatives to zero', () => {
      expect(nonNegative(-5)).toBe(0);
      expect(nonNegative(5)).toBe(5);
    });
  });

  describe('computeSweepAmount', () => {
    it('returns positive excess above target', () => {
      expect(computeSweepAmount(participantAbove)).toBe(100000);
    });

    it('returns negative shortfall below target', () => {
      expect(computeSweepAmount(participantBelow)).toBe(-80000);
    });

    it('returns zero at exact target', () => {
      expect(computeSweepAmount({ ...participantAbove, currentBalance: 100000 })).toBe(0);
    });
  });

  describe('shouldSweepHeader', () => {
    it('allows sweep above maximum', () => {
      expect(shouldSweepHeader(pool, 1100000)).toBe(true);
    });

    it('allows sweep above target + threshold', () => {
      expect(shouldSweepHeader(pool, 600000)).toBe(true);
    });

    it('blocks sweep below minimum', () => {
      expect(shouldSweepHeader(pool, 40000)).toBe(false);
    });

    it('blocks when auto sweep off', () => {
      expect(shouldSweepHeader({ ...pool, autoSweep: false }, 1100000)).toBe(false);
    });

    it('blocks when suspended', () => {
      expect(shouldSweepHeader({ ...pool, status: 'suspended' }, 1100000)).toBe(false);
    });
  });

  describe('buildSweepCandidates', () => {
    it('builds to_header sweep for participant above target', () => {
      const accounts = [header, participantAbove];
      const cands = buildSweepCandidates(pool, accounts, header.currentBalance);
      expect(cands.length).toBe(1);
      expect(cands[0].direction).toBe('to_header');
      expect(cands[0].amount).toBe(100000);
    });

    it('builds from_header sweep when participant below target and header has capacity', () => {
      const accounts = [header, participantBelow];
      const cands = buildSweepCandidates(pool, accounts, header.currentBalance);
      expect(cands.length).toBe(1);
      expect(cands[0].direction).toBe('from_header');
      expect(cands[0].amount).toBe(80000);
    });

    it('skips foreign currency participants', () => {
      const accounts = [header, { ...participantAbove, currency: 'USD' }];
      const cands = buildSweepCandidates(pool, accounts, header.currentBalance);
      expect(cands.length).toBe(0);
    });
  });

  describe('aggregateLiquidityByCurrency', () => {
    it('aggregates totals per currency', () => {
      const accounts = [header, participantAbove, participantBelow];
      const result = aggregateLiquidityByCurrency(accounts);
      expect(result.length).toBe(1);
      expect(result[0].currency).toBe('INR');
      expect(result[0].totalBalance).toBe(740000);
      expect(result[0].accountCount).toBe(3);
      expect(result[0].poolCount).toBe(3);
    });
  });

  describe('computePoolTargetGap', () => {
    it('returns positive gap when below target', () => {
      expect(computePoolTargetGap(pool, 50000)).toBe(50000);
    });

    it('returns negative gap when above target', () => {
      expect(computePoolTargetGap(pool, 150000)).toBe(-50000);
    });
  });

  describe('projectForecast', () => {
    it('projects balance from inflows and outflows', () => {
      const result = projectForecast(100000, [50000, 25000], [30000, 10000]);
      expect(result.projectedInflow).toBe(75000);
      expect(result.projectedOutflow).toBe(40000);
      expect(result.projectedBalance).toBe(135000);
    });
  });

  describe('confidenceByHorizon', () => {
    it('decays with horizon', () => {
      expect(confidenceByHorizon(3)).toBe(95);
      expect(confidenceByHorizon(15)).toBe(85);
      expect(confidenceByHorizon(60)).toBe(70);
      expect(confidenceByHorizon(200)).toBe(50);
    });
  });
});
