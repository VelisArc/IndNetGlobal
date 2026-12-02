/**
 * Pure multi-level BOM arithmetic. No Nest, TypeORM or database imports so
 * explosion, kit feasibility, yield and replenishment rules are testable.
 */

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface BomInputLine {
  component_sku: string;
  component_name?: string;
  quantity: number;
  wastage_pct?: number;
  unit_cost?: number;
  uom?: string;
}

export interface BomDefinition {
  sku: string;
  name?: string;
  uom?: string;
  yield_pct?: number;
  lines: BomInputLine[];
}

export interface ExplodedLine {
  sku: string;
  name: string;
  level: number;
  path: string[];
  quantity: number;
  uom: string;
  wastage_pct: number;
  unit_cost: number;
  extended_cost: number;
  is_leaf: boolean;
}

export interface ExplosionResult {
  lines: ExplodedLine[];
  total_cost: number;
  max_depth: number;
  cycles: string[];
  truncated: boolean;
}

const MAX_DEPTH = 12;
const MAX_NODES = 5000;

/**
 * Depth-first multi-level explosion with cycle detection and a node cap.
 * Wastage is applied per line; yields convert output quantities into input
 * requirements at every level.
 */
export function explodeBom(
  rootSku: string,
  rootQuantity: number,
  definitions: BomDefinition[],
): ExplosionResult {
  const defMap = new Map<string, BomDefinition>();
  for (const definition of definitions) defMap.set(definition.sku, definition);

  const lines: ExplodedLine[] = [];
  const cycles: string[] = [];
  let maxDepth = 0;
  let truncated = false;

  const visit = (sku: string, quantity: number, level: number, path: string[]): void => {
    if (lines.length >= MAX_NODES) {
      truncated = true;
      return;
    }
    maxDepth = Math.max(maxDepth, level);
    const definition = defMap.get(sku);
    if (!definition || level >= MAX_DEPTH) return;
    const yieldPct = Math.max(1, Number(definition.yield_pct ?? 100) || 100);
    const inputQuantity = round4(quantity / (yieldPct / 100));

    for (const line of definition.lines) {
      if (lines.length >= MAX_NODES) {
        truncated = true;
        return;
      }
      const componentSku = String(line.component_sku || '').trim();
      if (!componentSku) continue;
      if (path.includes(componentSku)) {
        cycles.push([...path, componentSku].join(' > '));
        continue;
      }
      const wastage = Math.max(0, Number(line.wastage_pct) || 0);
      const required = round4(Math.max(0, Number(line.quantity) || 0) * inputQuantity * (1 + wastage / 100));
      const unitCost = Math.max(0, Number(line.unit_cost) || 0);
      const isLeaf = !defMap.has(componentSku);
      lines.push({
        sku: componentSku,
        name: line.component_name || componentSku,
        level: level + 1,
        path: [...path, componentSku],
        quantity: required,
        uom: line.uom || definition.uom || 'EA',
        wastage_pct: wastage,
        unit_cost: unitCost,
        extended_cost: round2(required * unitCost),
        is_leaf: isLeaf,
      });
      if (!isLeaf) visit(componentSku, required, level + 1, [...path, componentSku]);
    }
  };

  visit(rootSku, Math.max(0, Number(rootQuantity) || 0), 0, [rootSku]);
  const deepestLineLevel = lines.reduce((max, line) => Math.max(max, line.level), 0);
  return {
    lines,
    total_cost: round2(lines.reduce((sum, line) => sum + line.extended_cost, 0)),
    max_depth: Math.max(maxDepth, deepestLineLevel),
    cycles,
    truncated,
  };
}

export interface WhereUsedEntry {
  parent_sku: string;
  quantity: number;
  wastage_pct: number;
}

/** Immediate and higher-level parents that consume a component. */
export function whereUsed(
  component_sku: string,
  definitions: BomDefinition[],
): WhereUsedEntry[] {
  const target = String(component_sku || '').trim();
  const entries: WhereUsedEntry[] = [];
  for (const definition of definitions) {
    for (const line of definition.lines) {
      if (String(line.component_sku || '').trim() === target) {
        entries.push({
          parent_sku: definition.sku,
          quantity: round4(Math.max(0, Number(line.quantity) || 0)),
          wastage_pct: Math.max(0, Number(line.wastage_pct) || 0),
        });
      }
    }
  }
  return entries;
}

export interface Requirement {
  sku: string;
  required: number;
}

export interface FeasibilityLine {
  sku: string;
  required: number;
  available: number;
  reserved: number;
  shortfall: number;
}

export interface FeasibilityResult {
  feasible: boolean;
  lines: FeasibilityLine[];
  missing_count: number;
}

/** Aggregate identical requirements, then compare against free stock. */
export function kitFeasibility(
  requirements: Requirement[],
  stock: Record<string, number>,
  reserved: Record<string, number> = {},
): FeasibilityResult {
  const totals = new Map<string, number>();
  for (const requirement of requirements) {
    const sku = String(requirement.sku || '').trim();
    if (!sku) continue;
    totals.set(sku, round4((totals.get(sku) || 0) + Math.max(0, Number(requirement.required) || 0)));
  }
  const lines: FeasibilityLine[] = [];
  for (const [sku, required] of totals.entries()) {
    const onHand = Math.max(0, Number(stock[sku]) || 0);
    const held = Math.max(0, Number(reserved[sku]) || 0);
    const available = round4(Math.max(0, onHand - held));
    lines.push({
      sku,
      required,
      available,
      reserved: held,
      shortfall: round4(Math.max(0, required - available)),
    });
  }
  const missing = lines.filter((line) => line.shortfall > 0).length;
  return { feasible: missing === 0, lines, missing_count: missing };
}

export interface YieldInput {
  produced: number;
  scrapped: number;
  planned: number;
  expected_yield_pct?: number;
}

export interface YieldResult {
  actual_yield_pct: number;
  scrap_pct: number;
  deviation_pct: number;
  grade: 'exceeds' | 'meets' | 'below' | 'critical';
}

/** Actual first-pass yield against planned input and an expected target. */
export function assemblyYield(input: YieldInput): YieldResult {
  const produced = Math.max(0, Number(input.produced) || 0);
  const scrapped = Math.max(0, Number(input.scrapped) || 0);
  const planned = Math.max(0, Number(input.planned) || 0);
  const expected = Math.max(1, Number(input.expected_yield_pct ?? 95) || 95);
  const actual = planned > 0 ? round2((produced / planned) * 100) : 0;
  const scrapPct = planned > 0 ? round2((scrapped / planned) * 100) : 0;
  const deviation = round2(actual - expected);
  const grade: YieldResult['grade'] =
    actual >= expected + 2 ? 'exceeds' : actual >= expected ? 'meets' : actual >= expected - 10 ? 'below' : 'critical';
  return { actual_yield_pct: actual, scrap_pct: scrapPct, deviation_pct: deviation, grade };
}

export interface ReplenishmentInput {
  requirements: Requirement[];
  stock: Record<string, number>;
  lead_time_days: number;
  safety_days: number;
  daily_usage: Record<string, number>;
}

export interface ReplenishmentLine {
  sku: string;
  required: number;
  available: number;
  safety_stock: number;
  lead_time_demand: number;
  suggested_qty: number;
}

/** Min/max style top-up using lead-time demand and safety stock. */
export function recommendedReplenishment(
  input: ReplenishmentInput,
): ReplenishmentLine[] {
  const totals = new Map<string, number>();
  for (const requirement of input.requirements) {
    const sku = String(requirement.sku || '').trim();
    if (!sku) continue;
    totals.set(sku, round4((totals.get(sku) || 0) + Math.max(0, Number(requirement.required) || 0)));
  }
  const leadTime = Math.max(0, Number(input.lead_time_days) || 0);
  const safetyDays = Math.max(0, Number(input.safety_days) || 0);
  const result: ReplenishmentLine[] = [];
  for (const [sku, required] of totals.entries()) {
    const available = Math.max(0, Number(input.stock?.[sku]) || 0);
    const usage = Math.max(0, Number(input.daily_usage?.[sku]) || 0);
    const leadTimeDemand = round4(usage * leadTime);
    const safetyStock = round4(usage * safetyDays);
    const target = round4(required + leadTimeDemand + safetyStock);
    result.push({
      sku,
      required,
      available: round4(available),
      lead_time_demand: leadTimeDemand,
      safety_stock: safetyStock,
      suggested_qty: round4(Math.max(0, target - available)),
    });
  }
  return result;
}
