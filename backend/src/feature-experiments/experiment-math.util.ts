/**
 * Deterministic flag evaluation and A/B allocation. The same actor always
 * lands in the same bucket for a given flag/experiment, without cookies or a
 * random number generator, so results are reproducible across devices.
 */

import type { FeatureExperiment, FeatureFlag } from './entities/experiment.entity';

export function normalizeKey(value: unknown): string {
  const key = String(value ?? '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{0,119}$/.test(key)) {
    throw new Error('Key must be 1-120 lowercase letters, digits, dots, dashes or underscores');
  }
  return key;
}

/** FNV-1a 32-bit hash, returned as a stable bucket in [0, 99]. */
export function bucketFor(...parts: string[]): number {
  let hash = 0x811c9dc5;
  const input = parts.join('|');
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % 100;
}

export interface FlagEvaluationContext {
  organization_id?: string;
  user_id?: string;
  roles?: string[];
  flag_key?: string;
}

/** True only when the flag is enabled, the actor's bucket is inside the rollout and roles allow it. */
export function isFlagEnabled(
  flag: Pick<FeatureFlag, 'status' | 'rollout_percentage' | 'allowed_roles'>,
  context: FlagEvaluationContext = {},
): boolean {
  if (flag.status !== 'enabled') return false;
  const rollout = Math.min(100, Math.max(0, Number(flag.rollout_percentage) || 0));
  if (rollout >= 100) {
    // Still enforce the role allowlist at full rollout.
    if (!rolesAllowed(flag.allowed_roles, context.roles)) return false;
    return true;
  }
  const actor = context.user_id || context.organization_id || 'anonymous';
  const bucket = bucketFor(String(context.organization_id || ''), actor, String(context.flag_key || ''));
  if (bucket >= rollout) return false;
  return rolesAllowed(flag.allowed_roles, context.roles);
}

function rolesAllowed(encoded: string | null | undefined, roles?: string[]): boolean {
  let allowed: string[] = [];
  try {
    const parsed = JSON.parse(String(encoded || '[]'));
    if (Array.isArray(parsed)) allowed = parsed.map((role) => String(role).toLowerCase());
  } catch {
    allowed = [];
  }
  if (!allowed.length) return true;
  const actual = (roles || []).map((role) => String(role).toLowerCase());
  return actual.some((role) => allowed.includes(role));
}

export interface Variant {
  key: string;
  weight: number;
}

export function parseVariants(encoded: string | null | undefined): Variant[] {
  let parsed: unknown = [];
  try {
    parsed = JSON.parse(String(encoded || '[]'));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => ({
      key: String(item.key ?? item.name ?? '').trim(),
      weight: Math.max(0, Number(item.weight) || 0),
    }))
    .filter((item) => item.key.length > 0);
}

/**
 * Pick a variant by deterministic cumulative weight. Returns null when the
 * experiment is not allocating traffic or no variant has positive weight.
 */
export function assignVariant(
  experiment: Pick<FeatureExperiment, 'status' | 'allocation_percentage' | 'variants'>,
  organizationId: string,
  userId: string,
): string | null {
  if (experiment.status !== 'running') return null;
  const allocation = Math.min(100, Math.max(0, Number(experiment.allocation_percentage) || 0));
  const key = String((experiment as any).experiment_key || '');
  if (bucketFor(organizationId, userId, key) >= allocation) return null;
  const variants = parseVariants(experiment.variants);
  const total = variants.reduce((sum, variant) => sum + variant.weight, 0);
  if (total <= 0) return null;
  const point = bucketFor(organizationId, userId, `${key}:variant`);
  let cursor = 0;
  for (const variant of variants) {
    cursor += (variant.weight / total) * 100;
    if (point < cursor) return variant.key;
  }
  return variants[variants.length - 1].key;
}

export function experimentSummary(
  experiments: Array<Pick<FeatureExperiment, 'status'>>,
  events: Array<{ event_type: string }>,
): Record<string, number> {
  const result: Record<string, number> = { total: experiments.length, events: events.length };
  for (const experiment of experiments) {
    result[experiment.status] = (result[experiment.status] || 0) + 1;
  }
  return result;
}
