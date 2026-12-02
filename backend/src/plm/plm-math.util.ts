/**
 * Pure bill-of-materials maths. No NestJS, no database, no side effects: this
 * module is deliberately dependency-free so multi-level explosion, cycle
 * detection and cost rollups can be exhaustively unit tested.
 */

export interface RevisionNode {
  id: string;
  sku?: string | null;
  product_name?: string;
}

export interface BomLineNode {
  id: string;
  parent_revision_id: string;
  child_revision_id: string | null;
  child_sku?: string | null;
  component_name: string;
  quantity: number | string;
  unit: string;
  scrap_pct: number | string;
  make_or_buy: string;
  unit_cost: number | string;
  status: string;
  position?: number;
  reference_designators?: string;
}

export interface ExplodedLine {
  line_id: string;
  revision_id: string;
  level: number;
  path: string;
  component_name: string;
  child_sku: string;
  child_revision_id: string | null;
  unit: string;
  quantity_each: number;
  scrap_pct: number;
  effective_quantity: number;
  cumulative_quantity: number;
  unit_cost: number;
  extended_cost: number;
  make_or_buy: string;
  reference_designators: string;
  is_leaf: boolean;
}

export interface ExplodeOptions {
  maxDepth?: number;
  maxNodes?: number;
}

const DEFAULT_MAX_DEPTH = 20;
const DEFAULT_MAX_NODES = 5000;
const EPSILON = 1e-9;

export function round(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function num(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Clamp an operator-supplied build quantity to a sane, safe range. */
export function revisionScaleGuard(quantity: number | string | null | undefined): number {
  const value = num(quantity);
  if (value <= 0) return 1;
  return Math.min(round(value, 4), 100000);
}

/** Effective consumption of one line, including its scrap allowance. */
export function effectiveQuantity(
  quantity: number | string,
  scrapPct: number | string,
): number {
  const q = Math.max(0, num(quantity));
  const scrap = Math.max(0, num(scrapPct));
  return round(q * (1 + scrap / 100), 6);
}

/**
 * True when adding `parent -> child` would close a loop in the assembly graph.
 * The walk starts at the proposed child so a self-reference is caught too.
 */
export function createsCycle(
  lines: BomLineNode[],
  parent_revision_id: string,
  child_revision_id: string,
): boolean {
  if (!parent_revision_id || !child_revision_id) return false;
  if (parent_revision_id === child_revision_id) return true;
  const children = new Map<string, BomLineNode[]>();
  for (const line of lines) {
    if (line.status !== 'active' || !line.child_revision_id) continue;
    const list = children.get(line.parent_revision_id) || [];
    list.push(line);
    children.set(line.parent_revision_id, list);
  }
  const seen = new Set<string>();
  const stack = [child_revision_id];
  while (stack.length) {
    const current = stack.pop() as string;
    if (current === parent_revision_id) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const line of children.get(current) || []) {
      if (line.child_revision_id) stack.push(line.child_revision_id);
    }
  }
  return false;
}

/**
 * Depth-first explosion of a multi-level BOM. Sub-assembly lines are expanded
 * into their children; purchased leaf lines contribute directly to cost.
 */
export function explodeBom(input: {
  rootRevisionId: string;
  rootQuantity?: number | string;
  revisions: RevisionNode[];
  lines: BomLineNode[];
  options?: ExplodeOptions;
}): ExplodedLine[] {
  const { rootRevisionId, revisions, lines } = input;
  const rootQuantity = Math.max(0, num(input.rootQuantity ?? 1));
  const maxDepth = input.options?.maxDepth ?? DEFAULT_MAX_DEPTH;
  const maxNodes = input.options?.maxNodes ?? DEFAULT_MAX_NODES;

  const revisionById = new Map(revisions.map((r) => [r.id, r]));
  const children = new Map<string, BomLineNode[]>();
  for (const line of lines) {
    if (line.status !== 'active') continue;
    const list = children.get(line.parent_revision_id) || [];
    list.push(line);
    children.set(line.parent_revision_id, list);
  }
  for (const list of children.values()) {
    list.sort(
      (a, b) => (num(a.position) - num(b.position)) || a.id.localeCompare(b.id),
    );
  }

  const result: ExplodedLine[] = [];
  const rootName =
    revisionById.get(rootRevisionId)?.product_name || rootRevisionId;

  const walk = (
    revisionId: string,
    parentCumulative: number,
    level: number,
    path: string,
    ancestors: Set<string>,
  ): void => {
    if (level > maxDepth) {
      throw new Error(`BOM nesting exceeds the ${maxDepth}-level limit`);
    }
    if (result.length >= maxNodes) {
      throw new Error(`BOM explosion exceeds the ${maxNodes}-line limit`);
    }
    for (const line of children.get(revisionId) || []) {
      const childId = line.child_revision_id;
      if (childId && ancestors.has(childId)) {
        throw new Error(
          `BOM cycle detected at ${path} > ${line.component_name}`,
        );
      }
      const perUnit = effectiveQuantity(line.quantity, line.scrap_pct);
      const cumulative = round(parentCumulative * perUnit, 6);
      const childRevision = childId ? revisionById.get(childId) : undefined;
      const hasChildren = Boolean(childId && (children.get(childId) || []).length);
      const isLeaf = !hasChildren;
      const unitCost =
        num(line.unit_cost) > 0
          ? num(line.unit_cost)
          : isLeaf && childRevision
            ? num((childRevision as any).total_cost)
            : 0;
      result.push({
        line_id: line.id,
        revision_id: revisionId,
        level,
        path,
        component_name: line.component_name,
        child_sku: line.child_sku || childRevision?.sku || '',
        child_revision_id: childId || null,
        unit: line.unit,
        quantity_each: num(line.quantity),
        scrap_pct: num(line.scrap_pct),
        effective_quantity: perUnit,
        cumulative_quantity: cumulative,
        unit_cost: unitCost,
        extended_cost: round(cumulative * unitCost, 2),
        make_or_buy: line.make_or_buy,
        reference_designators: line.reference_designators || '',
        is_leaf: isLeaf,
      });
      if (childId && hasChildren) {
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(childId);
        walk(
          childId,
          cumulative,
          level + 1,
          `${path} > ${line.component_name}`,
          nextAncestors,
        );
      }
    }
  };

  walk(rootRevisionId, rootQuantity, 0, rootName, new Set([rootRevisionId]));
  return result;
}

export interface RollupInput {
  exploded: ExplodedLine[];
  rootQuantity?: number | string;
  laborPerUnit?: number | string;
  overheadPct?: number | string;
}

export interface RollupResult {
  material_cost: number;
  labor_cost: number;
  overhead_cost: number;
  total_cost: number;
  priced_lines: number;
  component_count: number;
}

/** Leaf-only rollup avoids double counting sub-assembly lines. */
export function rollupCost(input: RollupInput): RollupResult {
  const leaves = input.exploded.filter((line) => line.is_leaf);
  const material = leaves.reduce((sum, line) => sum + num(line.extended_cost), 0);
  const labor = num(input.laborPerUnit) * Math.max(0, num(input.rootQuantity ?? 1));
  const overhead = material * (Math.max(0, num(input.overheadPct)) / 100);
  return {
    material_cost: round(material, 2),
    labor_cost: round(labor, 2),
    overhead_cost: round(overhead, 2),
    total_cost: round(material + labor + overhead, 2),
    priced_lines: leaves.filter((line) => line.unit_cost > EPSILON).length,
    component_count: leaves.length,
  };
}

export interface WhereUsedNode {
  revision_id: string;
  product_name: string;
  level: number;
  path: string;
  used_quantity: number;
}

/** Reverse BOM traversal: every assembly that consumes the target part. */
export function whereUsed(input: {
  targetRevisionId?: string | null;
  targetSku?: string | null;
  revisions: RevisionNode[];
  lines: BomLineNode[];
}): WhereUsedNode[] {
  const { revisions, lines } = input;
  const byId = new Map(revisions.map((r) => [r.id, r]));
  const targetIds = new Set<string>();
  if (input.targetRevisionId) targetIds.add(input.targetRevisionId);
  if (input.targetSku) {
    const sku = input.targetSku.trim().toLowerCase();
    for (const r of revisions) {
      if ((r.sku || '').trim().toLowerCase() === sku) targetIds.add(r.id);
    }
    for (const line of lines) {
      if ((line.child_sku || '').trim().toLowerCase() === sku && line.child_revision_id) {
        targetIds.add(line.child_revision_id);
      }
    }
  }
  const out: WhereUsedNode[] = [];
  const visited = new Set<string>();
  let frontier = [...targetIds];
  let level = 1;
  while (frontier.length && level <= DEFAULT_MAX_DEPTH) {
    const next: string[] = [];
    for (const consumedId of frontier) {
      for (const line of lines) {
        if (line.status !== 'active') continue;
        const matchesRevision = Boolean(
          line.child_revision_id && line.child_revision_id === consumedId,
        );
        const matchesSku = Boolean(
          !line.child_revision_id &&
          input.targetSku &&
          (line.child_sku || '').trim().toLowerCase() ===
            input.targetSku.trim().toLowerCase(),
        );
        if (!matchesRevision && !matchesSku) continue;
        const parent = line.parent_revision_id;
        if (visited.has(`${parent}:${consumedId}`)) continue;
        visited.add(`${parent}:${consumedId}`);
        const name = byId.get(parent)?.product_name || parent;
        out.push({
          revision_id: parent,
          product_name: name,
          level,
          path: name,
          used_quantity: effectiveQuantity(line.quantity, line.scrap_pct),
        });
        if (!next.includes(parent)) next.push(parent);
      }
    }
    frontier = next;
    level += 1;
  }
  return out;
}

export interface LineDiff {
  key: string;
  component_name: string;
  change: 'added' | 'removed' | 'changed';
  before?: BomLineNode;
  after?: BomLineNode;
  quantity_delta: number;
  cost_delta: number;
}

function lineKey(line: BomLineNode): string {
  return (
    line.child_revision_id ||
    (line.child_sku || '').trim().toLowerCase() ||
    line.component_name.trim().toLowerCase()
  );
}

export function compareRevisions(
  fromLines: BomLineNode[],
  toLines: BomLineNode[],
): LineDiff[] {
  const from = new Map(fromLines.filter((l) => l.status === 'active').map((l) => [lineKey(l), l]));
  const to = new Map(toLines.filter((l) => l.status === 'active').map((l) => [lineKey(l), l]));
  const diffs: LineDiff[] = [];
  for (const [key, line] of from) {
    const other = to.get(key);
    if (!other) {
      diffs.push({
        key,
        component_name: line.component_name,
        change: 'removed',
        before: line,
        quantity_delta: -num(line.quantity),
        cost_delta: -num(line.unit_cost),
      });
    } else {
      const qDelta = round(num(other.quantity) - num(line.quantity), 6);
      const cDelta = round(num(other.unit_cost) - num(line.unit_cost), 2);
      if (
        Math.abs(qDelta) > EPSILON ||
        Math.abs(cDelta) > EPSILON ||
        other.component_name !== line.component_name
      ) {
        diffs.push({
          key,
          component_name: other.component_name,
          change: 'changed',
          before: line,
          after: other,
          quantity_delta: qDelta,
          cost_delta: cDelta,
        });
      }
    }
  }
  for (const [key, line] of to) {
    if (!from.has(key)) {
      diffs.push({
        key,
        component_name: line.component_name,
        change: 'added',
        after: line,
        quantity_delta: num(line.quantity),
        cost_delta: num(line.unit_cost),
      });
    }
  }
  return diffs.sort((a, b) => a.component_name.localeCompare(b.component_name));
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildBomCsv(lines: ExplodedLine[]): string {
  const header = [
    'level',
    'path',
    'component',
    'sku',
    'unit',
    'qty_each',
    'scrap_pct',
    'effective_qty',
    'cumulative_qty',
    'unit_cost',
    'extended_cost',
    'make_or_buy',
    'references',
  ];
  const rows = lines.map((line) =>
    [
      line.level,
      line.path,
      line.component_name,
      line.child_sku,
      line.unit,
      line.quantity_each,
      line.scrap_pct,
      line.effective_quantity,
      line.cumulative_quantity,
      line.unit_cost,
      line.extended_cost,
      line.make_or_buy,
      line.reference_designators,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.join(','), ...rows].join('\r\n');
}
