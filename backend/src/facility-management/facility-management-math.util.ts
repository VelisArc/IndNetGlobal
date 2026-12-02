/* =====================================================================
   Pure facility calculations.

   Kept free of TypeORM/NestJS so the business rules are deterministic and
   independently testable. Every helper is pure: same input, same output.
   ===================================================================== */

export interface WorkOrderLike {
  status?: string | null;
  priority?: string | null;
  created_at?: string | Date | null;
  started_at?: string | Date | null;
  resolved_at?: string | Date | null;
  due_at?: string | Date | null;
  estimated_cost?: string | number | null;
  cost_actual?: string | number | null;
  estimated_hours?: string | number | null;
  actual_hours?: string | number | null;
}

export interface AssetLike {
  status?: string | null;
  condition?: string | null;
  purchase_cost?: string | number | null;
  warranty_expiry?: string | Date | null;
  next_maintenance_due?: string | Date | null;
}

export interface BookingLike {
  start_at?: string | Date | null;
  end_at?: string | Date | null;
  status?: string | null;
  attendee_count?: number | null;
}

const WORK_ORDER_TERMINAL = ['closed', 'cancelled'];
const WORK_ORDER_DONE = ['resolved', 'closed'];

export function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toDate(value: unknown): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value as any);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Overlap test for two half-open intervals [start, end).
 *
 * Touching intervals (one ends exactly when the other starts) do **not**
 * overlap, which is the expected behaviour for back-to-back bookings.
 */
export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * True when a proposed booking window collides with an existing confirmed
 * booking. Cancelled and no-show bookings do not block the room.
 */
export function hasBookingConflict(
  proposedStart: Date,
  proposedEnd: Date,
  existing: BookingLike[],
): BookingLike | null {
  const blocking = existing.filter((booking) => {
    if (booking.status && booking.status !== 'confirmed' && booking.status !== 'completed') {
      return false;
    }
    const start = toDate(booking.start_at);
    const end = toDate(booking.end_at);
    if (!start || !end) return false;
    return intervalsOverlap(proposedStart, proposedEnd, start, end);
  });
  return blocking[0] ?? null;
}

/**
 * Percentage of confirmed bookings whose attendee count fits the room
 * capacity. Returns null when no booking carries attendee data.
 */
export function bookingCapacityFit(
  bookings: BookingLike[],
  capacity: number,
): number | null {
  if (!capacity || capacity <= 0) return null;
  const withCounts = bookings.filter(
    (booking) => typeof booking.attendee_count === 'number' && booking.attendee_count > 0,
  );
  if (withCounts.length === 0) return null;
  const fitting = withCounts.filter(
    (booking) => (booking.attendee_count as number) <= capacity,
  ).length;
  return round2((fitting / withCounts.length) * 100);
}

/**
 * Work-order SLA roll-up.
 *
 * `overdue` counts non-terminal orders whose `due_at` has already passed.
 * `compliance_pct` is the share of completed orders that were resolved on
 * or before their due date.
 */
export function workOrderSla(workOrders: WorkOrderLike[], now = new Date()) {
  let total = 0;
  let open = 0;
  let completed = 0;
  let overdue = 0;
  let onTime = 0;
  let resolutionHoursTotal = 0;
  let resolutionSamples = 0;
  let estimatedCost = 0;
  let actualCost = 0;

  for (const wo of workOrders) {
    total += 1;
    const status = (wo.status || 'open').toLowerCase();
    const terminal = WORK_ORDER_TERMINAL.includes(status);
    const done = WORK_ORDER_DONE.includes(status);
    if (!terminal) open += 1;
    if (done) completed += 1;

    const dueAt = toDate(wo.due_at);
    if (!terminal && dueAt && dueAt.getTime() < now.getTime()) overdue += 1;

    const resolvedAt = toDate(wo.resolved_at);
    const createdAt = toDate(wo.created_at);
    if (resolvedAt && createdAt) {
      const hours = (resolvedAt.getTime() - createdAt.getTime()) / 3_600_000;
      if (Number.isFinite(hours) && hours >= 0) {
        resolutionHoursTotal += hours;
        resolutionSamples += 1;
      }
    }
    if (done && dueAt && resolvedAt) {
      if (resolvedAt.getTime() <= dueAt.getTime()) onTime += 1;
    }

    estimatedCost += toNumber(wo.estimated_cost);
    actualCost += toNumber(wo.cost_actual);
  }

  return {
    total,
    open,
    completed,
    overdue,
    compliance_pct: completed > 0 ? round2((onTime / completed) * 100) : null,
    avg_resolution_hours:
      resolutionSamples > 0 ? round2(resolutionHoursTotal / resolutionSamples) : null,
    estimated_cost_total: round2(estimatedCost),
    actual_cost_total: round2(actualCost),
    cost_variance: round2(actualCost - estimatedCost),
    cost_variance_pct:
      estimatedCost > 0 ? round2(((actualCost - estimatedCost) / estimatedCost) * 100) : null,
  };
}

/**
 * Asset condition/availability roll-up.
 */
export function assetAvailability(assets: AssetLike[], now = new Date()) {
  let total = 0;
  let operational = 0;
  let faulty = 0;
  let underMaintenance = 0;
  let warrantyExpired = 0;
  let maintenanceOverdue = 0;
  let bookValue = 0;

  for (const asset of assets) {
    total += 1;
    const status = (asset.status || '').toLowerCase();
    const condition = (asset.condition || '').toLowerCase();
    if (status === 'in_use' || status === 'available' || status === 'operational') {
      operational += 1;
    }
    if (status === 'faulty' || condition === 'poor' || condition === 'retired') faulty += 1;
    if (status === 'maintenance') underMaintenance += 1;

    const warranty = toDate(asset.warranty_expiry);
    if (warranty && warranty.getTime() < now.getTime()) warrantyExpired += 1;

    const nextDue = toDate(asset.next_maintenance_due);
    if (nextDue && nextDue.getTime() < now.getTime()) maintenanceOverdue += 1;

    bookValue += toNumber(asset.purchase_cost);
  }

  return {
    total,
    operational,
    faulty,
    under_maintenance: underMaintenance,
    warranty_expired: warrantyExpired,
    maintenance_overdue: maintenanceOverdue,
    availability_pct: total > 0 ? round2((operational / total) * 100) : 0,
    book_value: round2(bookValue),
  };
}

/**
 * Cost roll-up over work orders (estimate vs actual).
 */
export function costSummary(workOrders: WorkOrderLike[]) {
  let estimated = 0;
  let actual = 0;
  for (const wo of workOrders) {
    estimated += toNumber(wo.estimated_cost);
    actual += toNumber(wo.cost_actual);
  }
  const variance = actual - estimated;
  return {
    estimated_total: round2(estimated),
    actual_total: round2(actual),
    variance: round2(variance),
    variance_pct: estimated > 0 ? round2((variance / estimated) * 100) : null,
  };
}

/**
 * Preventive-maintenance plans whose next due date has passed.
 */
export function pmOverdueCount(
  plans: Array<{ status?: string | null; next_due_date?: string | Date | null }>,
  now = new Date(),
): number {
  let overdue = 0;
  for (const plan of plans) {
    if ((plan.status || '').toLowerCase() !== 'active') continue;
    const nextDue = toDate(plan.next_due_date);
    if (nextDue && nextDue.getTime() < now.getTime()) overdue += 1;
  }
  return overdue;
}

/**
 * Desk utilisation: the share of desks that are not sitting empty.
 */
export function deskUtilisation(desks: Array<{ status?: string | null }>): number {
  if (!desks.length) return 0;
  const inUse = desks.filter((desk) => {
    const status = (desk.status || '').toLowerCase();
    return status === 'assigned' || status === 'occupied';
  }).length;
  return round2((inUse / desks.length) * 100);
}

/**
 * Space utilisation: occupied area as a percentage of usable area.
 */
export function spaceUtilization(
  totalArea: number,
  usableArea: number,
  occupiedArea: number,
): { total_area_sqm: number; usable_area_sqm: number; occupied_area_sqm: number; utilization_pct: number; available_area_sqm: number } {
  const safeTotal = Math.max(0, totalArea);
  const safeUsable = Math.max(0, usableArea);
  const safeOccupied = Math.min(safeUsable, Math.max(0, occupiedArea));
  const pct = safeUsable > 0 ? round2((safeOccupied / safeUsable) * 100) : 0;
  return {
    total_area_sqm: safeTotal,
    usable_area_sqm: safeUsable,
    occupied_area_sqm: safeOccupied,
    utilization_pct: pct,
    available_area_sqm: safeUsable - safeOccupied,
  };
}

/**
 * Weighted priority score used to rank open work orders.
 */
export const PRIORITY_WEIGHTS: Record<string, number> = {
  urgent: 40,
  high: 30,
  medium: 20,
  low: 10,
};

export function workOrderPriorityScore(wo: WorkOrderLike): number {
  const priority = (wo.priority || 'medium').toLowerCase();
  const base = PRIORITY_WEIGHTS[priority] ?? PRIORITY_WEIGHTS.medium;
  const dueAt = toDate(wo.due_at);
  if (!dueAt) return base;
  const days = (dueAt.getTime() - Date.now()) / 86_400_000;
  if (days < 0) return base + 30;
  if (days < 1) return base + 20;
  if (days < 3) return base + 10;
  return base;
}
