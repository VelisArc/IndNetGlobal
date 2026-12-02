/**
 * Pure campaign math: segment rule matching, deterministic A/B variant
 * assignment, engagement rate rollups and winner picking. No I/O.
 */

export type RuleOp =
  | 'eq'
  | 'ne'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'contains'
  | 'startsWith'
  | 'endsWith'
  | 'exists'
  | 'notExists';

export interface SegmentRule {
  field: string;
  op: RuleOp;
  value?: unknown;
}

export interface SegmentDefinition {
  logic?: 'and' | 'or';
  rules?: SegmentRule[];
}

function readField(record: Record<string, any>, field: string): any {
  return field.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), record);
}

export function matchesRule(record: Record<string, any>, rule: SegmentRule): boolean {
  const actual = readField(record, rule.field);
  switch (rule.op) {
    case 'eq':
      return actual === rule.value;
    case 'ne':
      return actual !== rule.value;
    case 'gt':
      return Number(actual) > Number(rule.value);
    case 'gte':
      return Number(actual) >= Number(rule.value);
    case 'lt':
      return Number(actual) < Number(rule.value);
    case 'lte':
      return Number(actual) <= Number(rule.value);
    case 'in':
      return Array.isArray(rule.value) && rule.value.includes(actual);
    case 'contains':
      return (
        typeof actual === 'string' &&
        typeof rule.value === 'string' &&
        actual.toLowerCase().includes(rule.value.toLowerCase())
      );
    case 'startsWith':
      return (
        typeof actual === 'string' &&
        typeof rule.value === 'string' &&
        actual.toLowerCase().startsWith(rule.value.toLowerCase())
      );
    case 'endsWith':
      return (
        typeof actual === 'string' &&
        typeof rule.value === 'string' &&
        actual.toLowerCase().endsWith(rule.value.toLowerCase())
      );
    case 'exists':
      return actual !== undefined && actual !== null && actual !== '';
    case 'notExists':
      return actual === undefined || actual === null || actual === '';
    default:
      return false;
  }
}

export function matchesSegment(
  record: Record<string, any>,
  definition: SegmentDefinition,
): boolean {
  const rules = Array.isArray(definition?.rules) ? definition.rules : [];
  if (rules.length === 0) return false;
  const results = rules.map((r) => matchesRule(record, r));
  return (definition.logic ?? 'and') === 'or'
    ? results.some(Boolean)
    : results.every(Boolean);
}

/** Filter a dataset down to the records matching the segment. */
export function filterSegment<T extends Record<string, any>>(
  dataset: T[],
  definition: SegmentDefinition,
): T[] {
  return dataset.filter((record) => matchesSegment(record, definition));
}

/** FNV-1a 32-bit hash — stable across processes, unlike Math.random. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export interface VariantInput {
  key: string;
  weight: number;
}

/**
 * Deterministic weighted variant assignment: the same recipient key always
 * lands in the same variant, distributed by weight. Weights are normalised,
 * so they do not need to sum to 100.
 */
export function assignVariant(
  recipientKey: string,
  variants: VariantInput[],
): string | null {
  const active = variants.filter((v) => v.weight > 0);
  if (active.length === 0) return null;
  const total = active.reduce((s, v) => s + v.weight, 0);
  const bucket = fnv1a(recipientKey) % total;
  let cursor = 0;
  for (const v of active) {
    cursor += v.weight;
    if (bucket < cursor) return v.key;
  }
  return active[active.length - 1].key;
}

export interface SendLike {
  status: string;
  variant_key?: string;
}

export interface EventCounts {
  delivered: number;
  bounced: number;
  failed: number;
  opened: number;
  clicked: number;
  converted: number;
  unsubscribed: number;
  complained: number;
}

export interface CampaignRates {
  sends: number;
  delivered: number;
  bounced: number;
  failed: number;
  opened: number;
  clicked: number;
  converted: number;
  delivery_rate: number;
  open_rate: number;
  click_rate: number;
  conversion_rate: number;
  bounce_rate: number;
  total_revenue: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return round2((part / whole) * 100);
}

/** Roll up sends + events into engagement rates. */
export function campaignRates(
  sends: SendLike[],
  events: { event_type: string; revenue?: number }[],
): CampaignRates {
  const counts = events.reduce<EventCounts>(
    (acc, e) => {
      if (e.event_type in acc) acc[e.event_type as keyof EventCounts] += 1;
      return acc;
    },
    {
      delivered: 0,
      bounced: 0,
      failed: 0,
      opened: 0,
      clicked: 0,
      converted: 0,
      unsubscribed: 0,
      complained: 0,
    },
  );
  const delivered = sends.filter((s) => s.status === 'delivered').length + counts.delivered;
  const bounced = sends.filter((s) => s.status === 'bounced').length + counts.bounced;
  const failed = sends.filter((s) => s.status === 'failed').length + counts.failed;
  const totalRevenue = events.reduce((s, e) => s + Number(e.revenue ?? 0), 0);
  return {
    sends: sends.length,
    delivered,
    bounced,
    failed,
    opened: counts.opened,
    clicked: counts.clicked,
    converted: counts.converted,
    delivery_rate: pct(delivered, sends.length),
    open_rate: pct(counts.opened, delivered),
    click_rate: pct(counts.clicked, delivered),
    conversion_rate: pct(counts.converted, delivered),
    bounce_rate: pct(bounced, sends.length),
    total_revenue: round2(totalRevenue),
  };
}

export interface VariantStats {
  variant_key: string;
  sends: number;
  delivered: number;
  opened: number;
  clicked: number;
  converted: number;
  revenue: number;
}

export interface WinnerResult {
  winner: string | null;
  reason: string;
  stats: (VariantStats & { conversion_rate: number; open_rate: number })[];
}

/**
 * Pick the winning variant by conversion rate (tie-break: revenue), but only
 * when each variant has at least `minSample` delivered messages — otherwise
 * report "insufficient data" instead of a misleading winner.
 */
export function pickWinner(
  stats: VariantStats[],
  minSample = 30,
): WinnerResult {
  const enriched = stats.map((s) => ({
    ...s,
    conversion_rate: pct(s.converted, s.delivered),
    open_rate: pct(s.opened, s.delivered),
  }));
  const eligible = enriched.filter((s) => s.delivered >= minSample);
  if (eligible.length === 0) {
    return {
      winner: null,
      reason: `insufficient data: every variant needs >= ${minSample} delivered sends`,
      stats: enriched,
    };
  }
  const sorted = [...eligible].sort(
    (a, b) => b.conversion_rate - a.conversion_rate || b.revenue - a.revenue,
  );
  return { winner: sorted[0].variant_key, reason: 'highest conversion rate', stats: enriched };
}

/** Build the launch plan: one send per recipient with a deterministic variant. */
export function buildSendPlan(
  recipients: { id?: string; address: string; type: string }[],
  variants: VariantInput[],
  suppressed: Set<string>,
): { recipient: (typeof recipients)[number]; variant: string | null; suppressed: boolean }[] {
  return recipients.map((recipient) => {
    const key = recipient.id ?? recipient.address;
    const isSuppressed = suppressed.has(recipient.address.toLowerCase());
    return {
      recipient,
      variant: isSuppressed ? null : assignVariant(key, variants),
      suppressed: isSuppressed,
    };
  });
}
