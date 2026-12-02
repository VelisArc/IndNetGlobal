/**
 * Pure graph / scoring helpers for the Recall & Lot Traceability module.
 *
 * No NestJS, TypeORM or database imports live here: every function is
 * deterministic and safe to unit-test in isolation.
 */

export interface GenealogyRecord {
  lot_number: string;
  parent_lots?: string[] | null;
  child_lots?: string[] | null;
  quantity?: number | null;
  source_reference?: string | null;
}

export interface GenealogyNode {
  parents: string[];
  children: string[];
  quantity: number;
  source: string;
}

export type GenealogyIndex = Map<string, GenealogyNode>;

export interface TraceLink {
  from: string;
  to: string;
  type: string;
}

export interface GraphTraceResult {
  lots: string[];
  links: TraceLink[];
  depth: number;
  cycles: string[];
}

export interface BlastRadius {
  lots: string[];
  quantity: number;
  lot_count: number;
}

export interface RiskInput {
  severity: string;
  affected_quantity: number;
  exposure_days: number;
  customer_count: number;
  contained: boolean;
}

export interface ScoredResult {
  score: number;
  band: string;
  breakdown: Record<string, number>;
}

/** Round to two decimals without binary floating point drift in responses. */
export function round2(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function cleanLot(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) =>
    a.localeCompare(b),
  );
}

/**
 * Collapse genealogy rows into one deterministic adjacency index.
 * Duplicate lot numbers merge their parents/children and sum their quantity,
 * which is what happens when a lot appears on more than one transfer record.
 */
export function buildGenealogyIndex(records: GenealogyRecord[]): GenealogyIndex {
  const index: GenealogyIndex = new Map();

  for (const record of Array.isArray(records) ? records : []) {
    const lot = cleanLot(record?.lot_number);
    if (!lot) continue;
    const parents = Array.isArray(record?.parent_lots)
      ? record.parent_lots.map(cleanLot).filter(Boolean)
      : [];
    const children = Array.isArray(record?.child_lots)
      ? record.child_lots.map(cleanLot).filter(Boolean)
      : [];
    const quantity = round2(record?.quantity ?? 0);
    const source = cleanLot(record?.source_reference) || 'manual';

    const existing = index.get(lot);
    if (!existing) {
      index.set(lot, {
        parents: uniqueSorted(parents),
        children: uniqueSorted(children),
        quantity,
        source,
      });
      continue;
    }
    existing.parents = uniqueSorted([...existing.parents, ...parents]);
    existing.children = uniqueSorted([...existing.children, ...children]);
    existing.quantity = round2(existing.quantity + quantity);
    // Keep the first source deterministically: the index build order is stable.
    if (!existing.source || existing.source === 'manual') existing.source = source;
  }

  return index;
}

/**
 * Breadth-first traversal of the lot genealogy graph.
 *
 * - `forward` follows a lot to its children (where did this material go?).
 * - `backward` follows a lot to its parents (where did this material come from?).
 * - Visited + seen-link sets prevent duplicate work; a per-node parent chain
 *   distinguishes a genuine cycle from a harmless convergent branch.
 * - `maxDepth` caps expansion so a corrupted graph can never hang a request.
 */
export function traceLots(
  seedLots: string[],
  index: GenealogyIndex,
  direction: 'forward' | 'backward',
  maxDepth: number = 12,
): GraphTraceResult {
  const cap = Number.isFinite(maxDepth) ? Math.max(0, Math.trunc(maxDepth)) : 12;
  const seeds = uniqueSorted((Array.isArray(seedLots) ? seedLots : []).map(cleanLot));
  const visited = new Set<string>(seeds);
  const parents = new Map<string, string>();
  const seenLinks = new Set<string>();
  const links: TraceLink[] = [];
  const cycles = new Set<string>();
  const type = direction === 'forward' ? 'forward' : 'backward';
  const queue: Array<{ lot: string; depth: number }> = seeds.map((lot) => ({
    lot,
    depth: 0,
  }));
  let depth = 0;

  const isAncestor = (candidate: string, fromLot: string): boolean => {
    let cursor = parents.get(fromLot);
    const guard = new Set<string>([fromLot]);
    while (cursor && !guard.has(cursor)) {
      if (cursor === candidate) return true;
      guard.add(cursor);
      cursor = parents.get(cursor);
    }
    return false;
  };

  const describeCycle = (ancestor: string, at: string): string => {
    const chain: string[] = [at];
    const guard = new Set<string>([at]);
    let cursor = at;
    while (cursor !== ancestor) {
      const previous = parents.get(cursor);
      if (!previous || guard.has(previous)) break;
      chain.push(previous);
      guard.add(previous);
      cursor = previous;
    }
    const ordered = chain.reverse();
    if (ordered[0] === ancestor) ordered.push(ancestor);
    return ordered.join('->');
  };

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || current.depth >= cap) continue;
    const node = index.get(current.lot);
    if (!node) continue;
    const neighbours = uniqueSorted(direction === 'forward' ? node.children : node.parents);

    for (const neighbour of neighbours) {
      const key = `${current.lot}->${neighbour}:${type}`;
      if (!seenLinks.has(key)) {
        seenLinks.add(key);
        links.push({ from: current.lot, to: neighbour, type });
      }
      if (!visited.has(neighbour)) {
        visited.add(neighbour);
        parents.set(neighbour, current.lot);
        const nextDepth = current.depth + 1;
        depth = Math.max(depth, nextDepth);
        queue.push({ lot: neighbour, depth: nextDepth });
      } else if (isAncestor(neighbour, current.lot)) {
        cycles.add(describeCycle(neighbour, current.lot));
      }
    }
  }

  return {
    lots: Array.from(visited).sort((a, b) => a.localeCompare(b)),
    links,
    depth,
    cycles: Array.from(cycles).sort((a, b) => a.localeCompare(b)),
  };
}

/** Distinct traced lots and their summed (deduplicated) on-hand quantity. */
export function blastRadius(
  result: GraphTraceResult,
  index: GenealogyIndex,
): BlastRadius {
  const lots = uniqueSorted((result?.lots || []).map(cleanLot));
  const quantity = lots.reduce(
    (sum, lot) => sum + Number(index.get(lot)?.quantity || 0),
    0,
  );
  return { lots, quantity: round2(quantity), lot_count: lots.length };
}

/**
 * Recall risk score, 0–100.
 *
 * Documented weights:
 *   severity        30  (critical 30, high 24, medium 16, low 8)
 *   quantity        25  (log-scaled against a 100 000 unit exposure)
 *   exposure days   20  (linear to a 90 day ceiling)
 *   customers       15  (linear to a 1 000 customer ceiling)
 *   containment     10  (0 when contained, 10 when still open)
 *
 * Bands: >=80 critical, >=60 high, >=35 moderate, otherwise low.
 */
export function recallRiskScore(input: RiskInput): ScoredResult {
  const severityPoints: Record<string, number> = {
    critical: 30,
    high: 24,
    medium: 16,
    low: 8,
  };
  const quantity = Math.max(0, Number(input?.affected_quantity) || 0);
  const exposureDays = Math.max(0, Number(input?.exposure_days) || 0);
  const customers = Math.max(0, Number(input?.customer_count) || 0);

  const breakdown = {
    severity: severityPoints[String(input?.severity)] || 0,
    quantity: round2(
      Math.min(
        25,
        (25 * Math.log10(1 + quantity)) / Math.log10(1 + 100_000),
      ),
    ),
    exposure: round2(Math.min(20, (20 * Math.min(exposureDays, 90)) / 90)),
    customers: round2(Math.min(15, (15 * Math.min(customers, 1000)) / 1000)),
    containment: input?.contained ? 0 : 10,
  };
  const raw = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  const score = Math.max(0, Math.min(100, round2(raw)));
  const band = score >= 80 ? 'critical' : score >= 60 ? 'high' : score >= 35 ? 'moderate' : 'low';
  return { score, band, breakdown };
}

/**
 * Mock-drill performance score, 0–100.
 *
 *   speed     40 (full marks at or under target, linear decay to zero at 2x target)
 *   coverage  35 (log-scaled against 100 traced lots)
 *   findings  25 (25 minus 5 per finding)
 *
 * Grades: >=85 A, >=70 B, >=50 C, otherwise D.
 */
export function drillScore(
  targetMinutes: number,
  actualMinutes: number,
  lotsTraced: number,
  findingsCount: number,
): { score: number; grade: string; breakdown: Record<string, number> } {
  const target = Math.max(0, Number(targetMinutes) || 0);
  const actual = Math.max(0, Number(actualMinutes) || 0);
  const lots = Math.max(0, Number(lotsTraced) || 0);
  const findings = Math.max(0, Number(findingsCount) || 0);

  let speed: number;
  if (target <= 0) speed = actual <= 0 ? 40 : 0;
  else speed = Math.max(0, Math.min(40, 40 - (40 * Math.max(0, actual - target)) / target));

  const breakdown = {
    speed: round2(speed),
    coverage: round2(Math.min(35, (35 * Math.log10(1 + lots)) / Math.log10(101))),
    findings: round2(Math.max(0, Math.min(25, 25 - 5 * findings))),
  };
  const raw = breakdown.speed + breakdown.coverage + breakdown.findings;
  const score = Math.max(0, Math.min(100, round2(raw)));
  const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D';
  return { score, grade, breakdown };
}
