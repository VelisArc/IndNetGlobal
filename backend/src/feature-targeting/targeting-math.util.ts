const FNV_PRIME_32 = 16777619;
const FNV_OFFSET_32 = 2166136261;

/** FNV-1a 32-bit hash of a string, deterministic across runs. */
function hash32(input: string): number {
  let h = FNV_OFFSET_32;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = (h * FNV_PRIME_32) >>> 0;
  }
  return h >>> 0;
}

/** Bucket a user into [0, 100) for stable gradual rollout stickiness. */
export function rolloutBucket(userId: string, flagKey: string): number {
  const hash = hash32(`${flagKey}|${userId}`);
  return hash % 100;
}

export type RuleOperator = 'eq' | 'in' | 'contains' | 'gt' | 'lt' | 'gte' | 'lte';

export interface Condition {
  attribute: string;
  operator: RuleOperator;
  value: unknown;
}

/** Evaluate a single condition against a context attribute map. */
export function matchCondition(condition: Condition, ctx: Record<string, unknown>): boolean {
  const actual = ctx[condition.attribute];
  const expected = condition.value;

  switch (condition.operator) {
    case 'eq':
      return actual === expected;
    case 'in': {
      const list = Array.isArray(expected) ? expected : [expected];
      return list.includes(actual);
    }
    case 'contains': {
      if (typeof actual !== 'string' && !Array.isArray(actual)) return false;
      const needle = String(expected);
      if (Array.isArray(actual)) return actual.some((v) => String(v) === needle);
      return String(actual).includes(needle);
    }
    case 'gt':
      return Number(actual) > Number(expected);
    case 'lt':
      return Number(actual) < Number(expected);
    case 'gte':
      return Number(actual) >= Number(expected);
    case 'lte':
      return Number(actual) <= Number(expected);
    default:
      return false;
  }
}

/** Evaluate all conditions of a rule (all must match). */
export function matchRule(conditions: Condition[], ctx: Record<string, unknown>): boolean {
  return conditions.every((c) => matchCondition(c, ctx));
}

export type FlagVariant = 'on' | 'off';

export interface EvaluationResult {
  variant: FlagVariant;
  enabled: boolean;
  reason: 'targeting' | 'rollout' | 'default';
  flagId: string;
  flagKey: string;
  rolloutBucket?: number;
}

export function clampRollout(pct: number): number {
  return Math.min(100, Math.max(0, pct));
}
