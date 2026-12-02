import {
  allocateByOwnership,
  buildDistributionSchedule,
  distributionCapacity,
  equityCarryingAmount,
  equityMethodShare,
  round2,
  summariseVenture,
  validateOwnership,
} from './joint-venture-math.util';

describe('joint venture math', () => {
  it('validates ownership that sums to 100', () => {
    const check = validateOwnership([60, 40]);
    expect(check.balanced).toBe(true);
    expect(check.total_pct).toBe(100);
    expect(check.count).toBe(2);
  });

  it('flags unbalanced ownership', () => {
    const check = validateOwnership([60, 30]);
    expect(check.balanced).toBe(false);
    expect(check.difference_pct).toBe(10);
  });

  it('allocates an amount by ownership with an exact total', () => {
    const allocations = allocateByOwnership(1000, [60, 40]);
    expect(allocations[0]).toBe(600);
    expect(allocations[1]).toBe(400);
    expect(allocations.reduce((sum, value) => sum + value, 0)).toBe(1000);
  });

  it('absorbs the rounding residual in the final allocation', () => {
    const allocations = allocateByOwnership(100, [33.33, 33.33, 33.34]);
    expect(allocations.reduce((sum, value) => sum + value, 0)).toBe(100);
  });

  it('splits evenly when ownership is all zero', () => {
    const allocations = allocateByOwnership(900, [0, 0, 0]);
    expect(allocations.reduce((sum, value) => sum + value, 0)).toBe(900);
  });

  it('computes the equity-method share of profit', () => {
    expect(equityMethodShare(1000, 40)).toBe(400);
    expect(equityMethodShare(1000, 0)).toBe(0);
  });

  it('rolls forward the equity carrying amount', () => {
    expect(equityCarryingAmount(5000, 400, 100)).toBe(5300);
    expect(equityCarryingAmount(5000, 400, 100, 200)).toBe(5100);
    expect(equityCarryingAmount(100, 0, 500)).toBe(0);
  });

  it('computes distribution capacity by ownership', () => {
    expect(distributionCapacity(10000, 40)).toBe(4000);
    expect(distributionCapacity(-500, 40)).toBe(0);
  });

  it('builds a per-partner distribution schedule', () => {
    const schedule = buildDistributionSchedule(1000, [60, 40]);
    expect(schedule).toHaveLength(2);
    expect(schedule[0].amount).toBe(600);
    expect(schedule[1].amount).toBe(400);
  });

  it('summarises a venture', () => {
    const summary = summariseVenture({
      ownershipPcts: [60, 40],
      contributedCapital: 600,
      committedCapital: 1000,
      retainedEarnings: 500,
    });
    expect(summary.partners).toBe(2);
    expect(summary.ownership_balanced).toBe(true);
    expect(summary.funding_gap).toBe(400);
    expect(summary.distributable).toBe(500);
  });

  it('rounds monetary values to two decimals', () => {
    expect(round2(1.005)).toBe(1.01);
  });
});