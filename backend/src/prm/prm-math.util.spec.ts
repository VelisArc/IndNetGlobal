import {
  dealProtectionActive,
  dealSummary,
  mdfUtilization,
  partnerRollup,
  partnerScore,
  roundRobinPartner,
  tierRecommendation,
} from './prm-math.util';

describe('partnerScore', () => {
  const base = {
    tier: 'bronze' as const,
    status: 'active' as const,
    totalRegisteredDeals: 10,
    totalWonDeals: 4,
    registeredPipelineValue: 200_000,
    wonPipelineValue: 120_000,
    certified: true,
    mdfSpentRatio: 0.5,
  };

  it('scores a bronze active partner deterministically', () => {
    expect(partnerScore(base)).toBeGreaterThanOrEqual(0);
    expect(partnerScore(base)).toBeLessThanOrEqual(100);
  });

  it('caps at 100', () => {
    const platinum = { ...base, tier: 'platinum' as const, totalWonDeals: 100, wonPipelineValue: 2_000_000 };
    expect(partnerScore(platinum)).toBe(100);
  });

  it('applies suspended multiplier', () => {
    const active = partnerScore(base);
    const suspended = partnerScore({ ...base, status: 'suspended' });
    expect(suspended).toBeLessThan(active);
  });

  it('gives no velocity points when data missing', () => {
    const noVelocity = partnerScore({ ...base, avgDealCloseDays: undefined });
    const withVelocity = partnerScore({ ...base, avgDealCloseDays: 30 });
    expect(withVelocity).toBeGreaterThanOrEqual(noVelocity);
  });
});

describe('tierRecommendation', () => {
  it('holds when below all thresholds', () => {
    const result = tierRecommendation('bronze', { score: 30, totalWonDeals: 0, wonPipelineValue: 0 });
    expect(result.action).toBe('hold');
    expect(result.recommendedTier).toBe('bronze');
  });

  it('upgrades bronze to silver when thresholds met', () => {
    const result = tierRecommendation('bronze', { score: 72, totalWonDeals: 7, wonPipelineValue: 200_000 });
    expect(result.action).toBe('upgrade');
    expect(result.recommendedTier).toBe('silver');
  });

  it('recommends the highest qualifying tier', () => {
    const result = tierRecommendation('bronze', { score: 92, totalWonDeals: 30, wonPipelineValue: 2_000_000 });
    expect(result.recommendedTier).toBe('platinum');
  });

  it('downgrades sustained underperformance', () => {
    const result = tierRecommendation('platinum', { score: 30, totalWonDeals: 0, wonPipelineValue: 0 });
    expect(result.action).toBe('downgrade');
  });
});

describe('dealProtectionActive', () => {
  it('is true within window', () => {
    const future = new Date(Date.now() + 86_400_000 * 30);
    expect(dealProtectionActive({ status: 'registered', protectionExpiresOn: future })).toBe(true);
  });

  it('is false after expiry', () => {
    const past = new Date(Date.now() - 86_400_000);
    expect(dealProtectionActive({ status: 'registered', protectionExpiresOn: past })).toBe(false);
  });

  it('is false once deal left registered state', () => {
    const future = new Date(Date.now() + 86_400_000 * 30);
    expect(dealProtectionActive({ status: 'won', protectionExpiresOn: future })).toBe(false);
    expect(dealProtectionActive({ status: 'registered', protectionExpiresOn: null })).toBe(false);
  });
});

describe('mdfUtilization', () => {
  it('computes utilization and headroom', () => {
    const u = mdfUtilization({ totalBudget: 100_000, allocatedBudget: 60_000, spentBudget: 40_000 });
    expect(u.utilizationPct).toBe(40);
    expect(u.headroomPct).toBe(60);
    expect(u.availableBudget).toBe(60_000);
    expect(u.overCommitted).toBe(false);
  });

  it('flags over-commitment', () => {
    const u = mdfUtilization({ totalBudget: 50_000, allocatedBudget: 80_000, spentBudget: 10_000 });
    expect(u.overCommitted).toBe(true);
    expect(u.availableBudget).toBe(40_000);
  });
});

describe('roundRobinPartner', () => {
  it('picks fewest active leads, ties broken by score', () => {
    const partners = [
      { id: 'a', score: 50, activeLeads: 5 },
      { id: 'b', score: 90, activeLeads: 2 },
      { id: 'c', score: 80, activeLeads: 2 },
    ];
    const pick = roundRobinPartner(partners);
    expect(pick?.id).toBe('b'); // tied on leads, higher score wins tiebreak
  });

  it('returns null for empty list', () => {
    expect(roundRobinPartner([])).toBeNull();
  });
});

describe('dealSummary', () => {
  it('computes win rate and values', () => {
    const deals = [
      { status: 'won' as const, estimatedValue: 10_000, actualValue: 9_500, registeredOn: new Date('2026-01-01'), closedAt: new Date('2026-01-10') },
      { status: 'lost' as const, estimatedValue: 20_000, actualValue: 0, registeredOn: new Date('2026-02-01'), closedAt: new Date('2026-02-05') },
      { status: 'registered' as const, estimatedValue: 30_000, actualValue: 0, registeredOn: new Date('2026-03-01'), closedAt: null },
    ];
    const s = dealSummary(deals);
    expect(s.total).toBe(3);
    expect(s.won).toBe(1);
    expect(s.winRatePct).toBe(33.33);
    expect(s.wonValue).toBe(9_500);
    expect(s.averageCloseDays).toBe(9);
  });
});

describe('partnerRollup', () => {
  it('combines score, tier rec, deals and mdf', () => {
    const r = partnerRollup({
      partnerId: 'p1',
      tier: 'silver',
      status: 'active',
      totalRegisteredDeals: 8,
      totalWonDeals: 3,
      registeredPipelineValue: 150_000,
      wonPipelineValue: 90_000,
      certified: false,
      mdfSpentRatio: 0.2,
      avgDealCloseDays: 45,
      deals: [],
      mdf: { totalBudget: 50_000, allocatedBudget: 20_000, spentBudget: 10_000 },
    });
    expect(r.score).toBeGreaterThan(0);
    expect(r.tier).toBe('silver');
    expect(r.mdf.utilizationPct).toBe(20);
    expect(r.certified).toBe(false);
  });
});
