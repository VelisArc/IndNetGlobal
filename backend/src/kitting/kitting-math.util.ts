/**
 * Pure bill-of-material arithmetic for kits. No Nest or TypeORM imports, so
 * wastage, feasibility and pricing rules are exhaustively testable.
 */

export interface ComponentInput {
  component_sku: string;
  component_name?: string;
  quantity: number;
  wastage_pct?: number;
  optional?: boolean;
  unit_cost?: number;
}

export interface ExplodedLine {
  component_sku: string;
  component_name: string;
  required_qty: number;
  available_qty: number;
  shortfall_qty: number;
  unit_cost: number;
  line_cost: number;
  optional: boolean;
}

export interface ExplosionResult {
  lines: ExplodedLine[];
  component_cost: number;
  feasible_qty: number;
  shortfall_count: number;
  can_build: boolean;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/** Per-unit requirement including a percentage wastage allowance. */
export function requirementPerUnit(
  quantity: number,
  wastagePct = 0,
): number {
  const base = Math.max(0, Number(quantity) || 0);
  const raw = Number(wastagePct);
  // A wastage allowance above 100% is invalid input, not a 200% uplift.
  const wastage = Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : 0;
  return round4(base * (1 + wastage / 100));
}

/**
 * Explode a bill of materials for a requested build quantity against declared
 * stock. The maximum buildable quantity is the tightest mandatory component
 * constraint; optional components never block a build.
 */
export function explodeKit(
  components: ComponentInput[],
  buildQty: number,
  stock: Record<string, number> = {},
): ExplosionResult {
  const qty = Math.max(0, Number(buildQty) || 0);
  let tightest: number | null = null;
  let shortfallCount = 0;
  let componentCost = 0;
  const lines: ExplodedLine[] = components.map((component) => {
    const perUnit = requirementPerUnit(component.quantity, component.wastage_pct);
    const requiredQty = round4(perUnit * qty);
    const availableQty = round4(Math.max(0, Number(stock[component.component_sku]) || 0));
    const shortfallQty = round4(Math.max(0, requiredQty - availableQty));
    const unitCost = Math.max(0, Number(component.unit_cost) || 0);
    const lineCost = round2(requiredQty * unitCost);
    if (shortfallQty > 0 && !component.optional) shortfallCount += 1;
    if (!component.optional) {
      const perUnitCapacity = perUnit > 0 ? Math.floor(availableQty / perUnit) : 0;
      tightest = tightest === null ? perUnitCapacity : Math.min(tightest, perUnitCapacity);
    }
    componentCost = round2(componentCost + lineCost);
    return {
      component_sku: component.component_sku,
      component_name: component.component_name ?? '',
      required_qty: requiredQty,
      available_qty: availableQty,
      shortfall_qty: shortfallQty,
      unit_cost: round4(unitCost),
      line_cost: lineCost,
      optional: Boolean(component.optional),
    };
  });
  return {
    lines,
    component_cost: componentCost,
    feasible_qty: Math.max(0, tightest ?? 0),
    shortfall_count: shortfallCount,
    can_build: shortfallCount === 0 && qty > 0,
  };
}

export type KitPricingMode = 'fixed' | 'sum_components' | 'discount_pct';

export interface PricingInput {
  mode: KitPricingMode;
  component_cost: number;
  fixed_price?: number;
  discount_pct?: number;
}

export interface PricingResult {
  selling_price: number;
  cost: number;
  margin: number;
  margin_pct: number;
  customer_saving: number;
}

/** Deterministic bundle price; `discount_pct` reduces the component cost sum. */
export function kitPricing(input: PricingInput): PricingResult {
  const cost = round2(Math.max(0, Number(input.component_cost) || 0));
  let sellingPrice: number;
  if (input.mode === 'fixed') {
    sellingPrice = round2(Math.max(0, Number(input.fixed_price) || 0));
  } else if (input.mode === 'discount_pct') {
    const pct = Math.max(0, Math.min(100, Number(input.discount_pct) || 0));
    sellingPrice = round2(cost * (1 - pct / 100));
  } else {
    sellingPrice = cost;
  }
  const margin = round2(sellingPrice - cost);
  return {
    selling_price: sellingPrice,
    cost,
    margin,
    margin_pct: sellingPrice > 0 ? round2((margin / sellingPrice) * 100) : 0,
    customer_saving: round2(Math.max(0, cost - sellingPrice)),
  };
}
