/**
 * Backwards-compatible adapter over the canonical facility math core.
 *
 * The operational surface (`/private/facilities`) originally carried its own
 * copy of these calculations. They are now delegated to
 * `facility-management-math.util.ts` so both API surfaces report identical
 * numbers, and the legacy snake_case shapes are preserved for existing
 * consumers of this module.
 */

import {
  assetAvailability as canonicalAssetAvailability,
  spaceUtilization as canonicalSpaceUtilization,
  workOrderSla as canonicalWorkOrderSla,
  costSummary as canonicalCostSummary,
  pmOverdueCount as canonicalPmOverdueCount,
  round2,
  toDate,
  toNumber,
} from './facility-management-math.util';

export interface SpaceUtilization {
  total_area_sqm: number;
  usable_area_sqm: number;
  occupied_area_sqm: number;
  utilization_pct: number;
  available_area_sqm: number;
}

export interface WorkOrderSla {
  total: number;
  completed: number;
  on_time: number;
  overdue: number;
  compliance_pct: number;
  avg_resolution_hours: number;
}

export interface CostSummary {
  estimated_total: number;
  actual_total: number;
  variance: number;
  variance_pct: number;
}

export interface AssetAvailability {
  total: number;
  operational: number;
  maintenance: number;
  faulty: number;
  decommissioned: number;
  availability_pct: number;
}

export function spaceUtilization(
  totalArea: number,
  usableArea: number,
  occupiedArea: number,
): SpaceUtilization {
  return canonicalSpaceUtilization(totalArea, usableArea, occupiedArea);
}

export function workOrderSla(
  workOrders: Array<{
    status: string;
    priority: string;
    due_at?: Date | string | null;
    resolved_at?: Date | string | null;
    created_at?: Date | string | null;
  }>,
): WorkOrderSla {
  const canonical = canonicalWorkOrderSla(
    workOrders.map((wo) => ({
      status: wo.status,
      priority: wo.priority,
      due_at: wo.due_at ?? null,
      resolved_at: wo.resolved_at ?? null,
      created_at: wo.created_at ?? null,
    })),
  );
  const completed = canonical.completed;
  const onTime = Math.round(((canonical.compliance_pct ?? 0) / 100) * completed);
  return {
    total: canonical.total,
    completed,
    on_time: onTime,
    overdue: canonical.overdue,
    compliance_pct: canonical.compliance_pct ?? 0,
    avg_resolution_hours: canonical.avg_resolution_hours ?? 0,
  };
}

export function costSummary(
  workOrders: Array<{ costEstimate?: string | number | null; costActual?: string | number | null }>,
): CostSummary {
  const canonical = canonicalCostSummary(
    workOrders.map((wo) => ({
      estimated_cost: wo.costEstimate ?? 0,
      actual_cost: wo.costActual ?? 0,
    })),
  );
  return {
    estimated_total: canonical.estimated_total,
    actual_total: canonical.actual_total,
    variance: canonical.variance,
    variance_pct: canonical.variance_pct,
  };
}

export function assetAvailability(
  assets: Array<{
    status?: string | null;
    condition?: string | null;
    purchase_cost?: string | number | null;
    warranty_expiry?: Date | string | null;
    next_maintenance_due?: Date | string | null;
  }>,
): AssetAvailability {
  const canonical = canonicalAssetAvailability(assets as any);
  const maintenance = canonical.under_maintenance;
  const decommissioned = assets.filter(
    (asset) => (asset.status || '').toLowerCase() === 'retired',
  ).length;
  const faulty = canonical.faulty;
  return {
    total: canonical.total,
    operational: canonical.operational,
    maintenance,
    faulty,
    decommissioned,
    availability_pct: canonical.availability_pct,
  };
}

export function pmOverdueCount(
  plans: Array<{ status: string; next_due_date?: Date | string | null }>,
): number {
  return canonicalPmOverdueCount(plans as any);
}

export { round2, toDate, toNumber };
