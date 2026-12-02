import {
  assignVariant,
  bucketFor,
  experimentSummary,
  isFlagEnabled,
  normalizeKey,
  parseVariants,
} from './experiment-math.util';

describe('experiment-math', () => {
  it('validates flag keys', () => {
    expect(normalizeKey(' New_Flag.1 ')).toBe('new_flag.1');
    expect(() => normalizeKey('bad key')).toThrow(/Key must be/);
  });

  it('produces stable buckets in range', () => {
    const a = bucketFor('org-1', 'user-1', 'flag');
    expect(a).toBe(bucketFor('org-1', 'user-1', 'flag'));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(100);
  });

  it('gates flags by status, rollout and role allowlist', () => {
    const base = { status: 'enabled' as const, rollout_percentage: 100, allowed_roles: '[]' };
    expect(isFlagEnabled(base, { organization_id: 'o', user_id: 'u' })).toBe(true);
    expect(isFlagEnabled({ ...base, status: 'disabled' })).toBe(false);
    expect(isFlagEnabled({ ...base, rollout_percentage: 0 })).toBe(false);
    expect(isFlagEnabled({ ...base, allowed_roles: '["admin"]' }, { roles: ['viewer'] })).toBe(false);
    expect(isFlagEnabled({ ...base, allowed_roles: '["admin"]' }, { roles: ['admin'] })).toBe(true);
  });

  it('keeps rollout decisions deterministic for a given actor', () => {
    const flag = { status: 'enabled' as const, rollout_percentage: 50, allowed_roles: '[]' };
    const ctx = { organization_id: 'org', user_id: 'user', flag_key: 'checkout-v2' };
    const first = isFlagEnabled(flag, ctx);
    for (let i = 0; i < 5; i += 1) {
      expect(isFlagEnabled(flag, ctx)).toBe(first);
    }
  });

  it('parses weighted variants and assigns one deterministically', () => {
    const variants = JSON.stringify([
      { key: 'control', weight: 50 },
      { key: 'treatment', weight: 50 },
    ]);
    expect(parseVariants(variants).map((v) => v.key)).toEqual(['control', 'treatment']);
    expect(parseVariants('{not json')).toEqual([]);
    const experiment = {
      status: 'running' as const,
      allocation_percentage: 100,
      variants,
      experiment_key: 'pricing-test',
    } as any;
    const variant = assignVariant(experiment, 'org', 'user');
    expect(['control', 'treatment']).toContain(variant);
    expect(assignVariant(experiment, 'org', 'user')).toBe(variant);
    expect(assignVariant({ ...experiment, status: 'draft' }, 'org', 'user')).toBeNull();
    expect(assignVariant({ ...experiment, allocation_percentage: 0 }, 'org', 'user')).toBeNull();
  });

  it('counts experiment statuses and events', () => {
    expect(
      experimentSummary(
        [{ status: 'running' }, { status: 'running' }, { status: 'draft' }] as any,
        [{ event_type: 'view' }],
      ),
    ).toEqual({ total: 3, events: 1, running: 2, draft: 1 });
  });
});
