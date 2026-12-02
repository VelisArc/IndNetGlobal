import {
  assignVariant,
  buildSendPlan,
  campaignRates,
  filterSegment,
  fnv1a,
  matchesSegment,
  pickWinner,
} from './campaign-math.util';

describe('campaign-math.util', () => {
  const dataset = [
    { id: 'a', tier: 'gold', spend: 5000, email: 'a@x.com', name: 'Alpha' },
    { id: 'b', tier: 'silver', spend: 500, email: 'b@x.com', name: 'Beta' },
    { id: 'c', tier: 'gold', spend: 9000, email: 'c@x.com', name: 'Gamma Corp' },
    { id: 'd', tier: 'bronze', spend: 10, name: 'NoEmail' },
  ];

  it('matchesSegment with AND logic', () => {
    expect(
      filterSegment(dataset, {
        logic: 'and',
        rules: [
          { field: 'tier', op: 'eq', value: 'gold' },
          { field: 'spend', op: 'gte', value: 1000 },
        ],
      }).map((r) => r.id),
    ).toEqual(['a', 'c']);
  });

  it('matchesSegment with OR logic and string ops', () => {
    expect(
      filterSegment(dataset, {
        logic: 'or',
        rules: [
          { field: 'name', op: 'contains', value: 'corp' },
          { field: 'tier', op: 'in', value: ['bronze'] },
        ],
      }).map((r) => r.id),
    ).toEqual(['c', 'd']);
  });

  it('supports exists / notExists / startsWith / numeric comparisons', () => {
    expect(
      filterSegment(dataset, { rules: [{ field: 'email', op: 'exists' }] }).length,
    ).toBe(3);
    expect(
      filterSegment(dataset, { rules: [{ field: 'email', op: 'notExists' }] }).map((r) => r.id),
    ).toEqual(['d']);
    expect(
      filterSegment(dataset, { rules: [{ field: 'email', op: 'startsWith', value: 'A@' }] }).map((r) => r.id),
    ).toEqual(['a']);
    expect(
      filterSegment(dataset, { rules: [{ field: 'spend', op: 'lt', value: 100 }] }).map((r) => r.id),
    ).toEqual(['d']);
  });

  it('empty rule set matches nothing', () => {
    expect(matchesSegment({ a: 1 }, { rules: [] })).toBe(false);
    expect(matchesSegment({ a: 1 }, {})).toBe(false);
  });

  it('fnv1a is deterministic', () => {
    expect(fnv1a('user-123')).toBe(fnv1a('user-123'));
    expect(fnv1a('user-123')).not.toBe(fnv1a('user-124'));
  });

  it('assignVariant is deterministic and weight-respecting', () => {
    const variants = [
      { key: 'A', weight: 50 },
      { key: 'B', weight: 50 },
    ];
    expect(assignVariant('r1', variants)).toBe(assignVariant('r1', variants));
    const counts = { A: 0, B: 0 } as Record<string, number>;
    for (let i = 0; i < 1000; i++) {
      const v = assignVariant(`user-${i}`, variants)!;
      counts[v] += 1;
    }
    expect(counts.A).toBeGreaterThan(350);
    expect(counts.B).toBeGreaterThan(350);
    expect(assignVariant('x', [])).toBeNull();
    expect(assignVariant('x', [{ key: 'A', weight: 0 }])).toBeNull();
  });

  it('campaignRates computes engagement funnel', () => {
    const sends = [
      { status: 'delivered', variant_key: 'A' },
      { status: 'delivered', variant_key: 'A' },
      { status: 'bounced', variant_key: 'B' },
      { status: 'sent', variant_key: 'B' },
    ];
    const events = [
      { event_type: 'opened', revenue: 0 },
      { event_type: 'opened', revenue: 0 },
      { event_type: 'clicked', revenue: 0 },
      { event_type: 'converted', revenue: 100 },
      { event_type: 'converted', revenue: 50.5 },
    ];
    const rates = campaignRates(sends, events);
    expect(rates.sends).toBe(4);
    expect(rates.delivered).toBe(2);
    expect(rates.delivery_rate).toBe(50);
    expect(rates.open_rate).toBe(100);
    expect(rates.click_rate).toBe(50);
    expect(rates.conversion_rate).toBe(100);
    expect(rates.bounce_rate).toBe(25);
    expect(rates.total_revenue).toBe(150.5);
  });

  it('pickWinner requires a minimum sample', () => {
    const stats = [
      { variant_key: 'A', sends: 10, delivered: 10, opened: 5, clicked: 2, converted: 3, revenue: 300 },
      { variant_key: 'B', sends: 10, delivered: 10, opened: 4, clicked: 1, converted: 1, revenue: 50 },
    ];
    const r = pickWinner(stats, 30);
    expect(r.winner).toBeNull();
    const r2 = pickWinner(stats, 5);
    expect(r2.winner).toBe('A');
  });

  it('buildSendPlan skips suppressed addresses and assigns variants', () => {
    const plan = buildSendPlan(
      [
        { id: '1', address: 'a@x.com', type: 'customer' },
        { id: '2', address: 'b@x.com', type: 'customer' },
      ],
      [{ key: 'A', weight: 100 }],
      new Set(['b@x.com']),
    );
    expect(plan[0].suppressed).toBe(false);
    expect(plan[0].variant).toBe('A');
    expect(plan[1].suppressed).toBe(true);
    expect(plan[1].variant).toBeNull();
  });
});
