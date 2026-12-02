/**
 * Pure warehouse execution maths. No NestJS or database dependencies so the
 * routing, slotting and sampling rules can be tested in isolation.
 */

export interface SlottingCandidate {
  id: string;
  code: string;
  zone: string;
  aisle: string;
  bay: string;
  level: string;
  max_weight_kg: number;
  max_volume_m3: number;
  current_units: number;
  status: string;
}

export interface SlottingRuleInput {
  category: string;
  velocity_class: 'fast' | 'medium' | 'slow';
  preferred_zone: string;
  max_weight_kg: number;
  max_volume_m3: number;
}

export interface SlottingScore {
  location_id: string;
  score: number;
  reasons: string[];
  eligible: boolean;
}

export interface PickPathInput {
  id: string;
  aisle: string;
  bay: string;
  level: string;
}

export interface SequencedPick extends PickPathInput {
  sequence: number;
  direction: 'forward' | 'reverse';
}

export interface VelocityItem {
  sku: string;
  annual_usage: number;
}

export interface SampleLocation {
  id: string;
  velocity_class: 'fast' | 'medium' | 'slow';
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Score a storage location for an item. Fast movers close to the pack line
 * (low aisle/bay) score higher; weight, volume and blocked status disqualify.
 */
export function slottingScore(
  location: SlottingCandidate,
  rule: SlottingRuleInput,
  item: { weight_kg: number; volume_m3: number; category: string; daily_velocity: number },
  packAisle = 0,
): SlottingScore {
  const reasons: string[] = [];
  if (location.status !== 'active') {
    return { location_id: location.id, score: 0, reasons: ['location is not active'], eligible: false };
  }
  if (item.weight_kg > location.max_weight_kg) {
    reasons.push(`weight ${item.weight_kg} exceeds capacity ${location.max_weight_kg}`);
  }
  if (item.volume_m3 > location.max_volume_m3) {
    reasons.push(`volume ${item.volume_m3} exceeds capacity ${location.max_volume_m3}`);
  }
  if (reasons.length > 0) {
    return { location_id: location.id, score: 0, reasons, eligible: false };
  }
  if (rule.category !== '*' && rule.category !== item.category) {
    reasons.push('category rule does not match');
  }
  if (location.zone !== rule.preferred_zone) {
    reasons.push('outside preferred zone');
  }

  const aisleDistance = Math.abs(parseNumeric(location.aisle) - packAisle);
  const bayDistance = parseNumeric(location.bay);
  const proximity = Math.max(0, 40 - aisleDistance * 4 - bayDistance * 1.5);
  const velocityBoost = Math.min(20, item.daily_velocity * 2);
  const zoneBoost = location.zone === rule.preferred_zone ? 25 : 0;
  const utilisation = location.max_volume_m3 > 0
    ? location.current_units / Math.max(1, location.max_volume_m3)
    : 0;
  const headroom = Math.max(0, 15 - utilisation * 15);
  const score = round2(Math.max(0, Math.min(100, proximity + velocityBoost + zoneBoost + headroom)));
  reasons.push(`proximity ${round2(proximity)}, velocity ${round2(velocityBoost)}, zone ${zoneBoost}, headroom ${round2(headroom)}`);
  return { location_id: location.id, score, reasons, eligible: true };
}

function parseNumeric(value: string): number {
  const match = String(value ?? '').match(/-?\d+(?:\.\d+)?/);
  if (!match) return 0;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * S-shape pick path: every aisle is traversed once, alternating direction so
 * the picker never walks back down an aisle. Ties break on bay then level.
 */
export function sequencePickPath<T extends PickPathInput>(tasks: T[]): SequencedPick[] {
  const sorted = [...tasks].sort((a, b) => {
    const aisleDiff = parseNumeric(a.aisle) - parseNumeric(b.aisle);
    if (aisleDiff !== 0) return aisleDiff;
    const bayA = parseNumeric(a.bay);
    const bayB = parseNumeric(b.bay);
    const bayDiff = bayA - bayB;
    if (bayDiff !== 0) return bayDiff;
    return parseNumeric(a.level) - parseNumeric(b.level);
  });

  const byAisle = new Map<string, T[]>();
  for (const task of sorted) {
    const rows = byAisle.get(task.aisle) ?? [];
    rows.push(task);
    byAisle.set(task.aisle, rows);
  }

  const result: SequencedPick[] = [];
  let aisleIndex = 0;
  for (const rows of byAisle.values()) {
    const direction: 'forward' | 'reverse' = aisleIndex % 2 === 0 ? 'forward' : 'reverse';
    const ordered = direction === 'reverse' ? [...rows].reverse() : rows;
    for (const task of ordered) {
      result.push({ ...task, direction, sequence: result.length + 1 });
    }
    aisleIndex += 1;
  }
  return result;
}

/**
 * ABC classification by cumulative annual usage: A <= 80%, B <= 95%, C rest.
 * Ties break on SKU for deterministic output.
 */
export function abcClassify(items: VelocityItem[]): Record<string, 'A' | 'B' | 'C'> {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.annual_usage), 0);
  const sorted = [...items].sort(
    (a, b) => b.annual_usage - a.annual_usage || a.sku.localeCompare(b.sku),
  );
  const out: Record<string, 'A' | 'B' | 'C'> = {};
  let cumulative = 0;
  for (const item of sorted) {
    cumulative += Math.max(0, item.annual_usage);
    const share = total > 0 ? (cumulative / total) * 100 : 0;
    out[item.sku] = share <= 80 ? 'A' : share <= 95 ? 'B' : 'C';
  }
  return out;
}

/**
 * Deterministic stratified cycle-count sample: all fast locations, half of
 * medium (rounded up), and a capped slice of slow locations.
 */
export function cycleCountSample(
  locations: SampleLocation[],
  limits: { medium?: number; slow?: number } = {},
): string[] {
  const grouped: Record<'fast' | 'medium' | 'slow', SampleLocation[]> = {
    fast: [],
    medium: [],
    slow: [],
  };
  for (const location of locations) {
    grouped[location.velocity_class]?.push(location);
  }
  const sortIds = (rows: SampleLocation[]) => rows.map((r) => r.id).sort();
  const take = (rows: SampleLocation[], fraction: number, cap: number) =>
    sortIds(rows).slice(0, Math.min(cap, Math.ceil(rows.length * fraction)));
  return [
    ...take(grouped.fast, 1, grouped.fast.length),
    ...take(grouped.medium, 0.5, limits.medium ?? 50),
    ...take(grouped.slow, 0.2, limits.slow ?? 25),
  ];
}

/**
 * Wave feasibility against a picker-minute budget.
 */
export function waveFeasibility(
  tasks: Array<{ aisle: string; status: string }>,
  pickerCount: number,
  availableMinutes: number,
  minutesPerPick = 1.5,
  travelPerAisleMinutes = 2,
): {
  feasible: boolean;
  estimated_minutes: number;
  capacity_minutes: number;
  open_lines: number;
  aisle_count: number;
} {
  const open = tasks.filter((task) => task.status === 'pending' || task.status === 'assigned');
  const aisles = new Set(open.map((task) => parseNumeric(task.aisle)));
  const estimated = round2(
    open.length * Math.max(0.1, minutesPerPick) + aisles.size * Math.max(0, travelPerAisleMinutes),
  );
  const capacity = round2(Math.max(0, pickerCount) * Math.max(0, availableMinutes));
  return {
    feasible: capacity >= estimated,
    estimated_minutes: estimated,
    capacity_minutes: capacity,
    open_lines: open.length,
    aisle_count: aisles.size,
  };
}

export function putawayScore(
  candidate: SlottingCandidate,
  item: { weight_kg: number; volume_m3: number; category: string; daily_velocity: number },
): { location_id: string; score: number; eligible: boolean; reasons: string[] } {
  return slottingScore(
    candidate,
    {
      category: item.category,
      velocity_class:
        item.daily_velocity >= 10 ? 'fast' : item.daily_velocity >= 2 ? 'medium' : 'slow',
      preferred_zone: candidate.zone,
      max_weight_kg: candidate.max_weight_kg,
      max_volume_m3: candidate.max_volume_m3,
    },
    item,
  );
}

export function varianceStatus(
  expected: number,
  counted: number,
  tolerancePercent = 2,
): 'match' | 'variance' | 'critical' {
  const diff = Math.abs(round2(counted) - round2(expected));
  if (diff === 0) return 'match';
  const tolerance = Math.max(0.01, (Math.abs(expected) * Math.max(0, tolerancePercent)) / 100);
  if (diff <= tolerance) return 'variance';
  return 'critical';
}
