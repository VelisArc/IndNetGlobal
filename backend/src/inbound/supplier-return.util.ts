import {
  InboundReturnDisposition,
  InboundReturnRecoveryStatus,
  InboundReturnStatus,
} from './entities/supplier-return.entity';

/**
 * A return may only reserve what a receipt actually accepted and no other
 * non-cancelled return has already claimed. Quantities are fixed-point units
 * (see utils/quantity.util) so this stays exact for numeric(12,4) columns.
 */
export function returnableUnits(
  acceptedUnits: number,
  committedUnits: number,
): number {
  if (!Number.isSafeInteger(acceptedUnits) || acceptedUnits < 0)
    throw new Error('acceptedUnits must be a non-negative fixed-point integer');
  if (!Number.isSafeInteger(committedUnits) || committedUnits < 0)
    throw new Error(
      'committedUnits must be a non-negative fixed-point integer',
    );
  return Math.max(0, acceptedUnits - committedUnits);
}

/** Net physical evidence for a purchase-order line after completed returns. */
export function netReceivedUnits(
  legacyDeliveryUnits: number,
  inboundAcceptedUnits: number,
  completedReturnUnits: number,
): number {
  const value =
    legacyDeliveryUnits + inboundAcceptedUnits - completedReturnUnits;
  return Number.isSafeInteger(value) ? value : 0;
}

export const INBOUND_RETURN_TRANSITIONS: Record<
  InboundReturnStatus,
  InboundReturnStatus[]
> = {
  pending: ['approved', 'cancelled'],
  approved: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionReturn(
  from: InboundReturnStatus,
  to: InboundReturnStatus,
): boolean {
  return (INBOUND_RETURN_TRANSITIONS[from] || []).includes(to);
}

/**
 * Weighted moving-average cost calculation rounded to 4 decimal places.
 * Preserves existing cost when incoming cost is absent or non-positive.
 */
export function computeMovingAverageCost(
  priorOnHand: number,
  priorAvgCost: number | null | undefined,
  addedQty: number,
  addedUnitCost: number | null | undefined,
): number | null {
  const unitCost = Number(addedUnitCost);
  if (!Number.isFinite(unitCost) || unitCost < 0) {
    return priorAvgCost != null && Number.isFinite(Number(priorAvgCost))
      ? Number(Number(priorAvgCost).toFixed(4))
      : null;
  }
  const qty = Number(addedQty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return priorAvgCost != null && Number.isFinite(Number(priorAvgCost))
      ? Number(Number(priorAvgCost).toFixed(4))
      : null;
  }
  const existingQty = Math.max(0, Number(priorOnHand) || 0);
  const existingCost =
    priorAvgCost != null && Number.isFinite(Number(priorAvgCost))
      ? Math.max(0, Number(priorAvgCost))
      : unitCost;
  const totalQty = existingQty + qty;
  if (totalQty <= 0) return Number(unitCost.toFixed(4));
  const avg = (existingQty * existingCost + qty * unitCost) / totalQty;
  return Number(avg.toFixed(4));
}

export function allocateLandedCostPerUnit(
  amount: number,
  acceptedQty: number,
): number {
  const charge = Number(amount);
  const qty = Number(acceptedQty);
  if (!Number.isFinite(charge) || charge <= 0)
    throw new Error('Landed cost amount must be positive');
  if (!Number.isFinite(qty) || qty <= 0)
    throw new Error('Receipt accepted quantity must be positive');
  return Number((charge / qty).toFixed(4));
}

export function canAcknowledgeReturnRecovery(
  status: InboundReturnStatus,
  disposition: InboundReturnDisposition,
  recoveryStatus: InboundReturnRecoveryStatus,
): boolean {
  return (
    status === 'completed' &&
    disposition !== 'scrap' &&
    (recoveryStatus === 'awaiting_supplier' || recoveryStatus === 'disputed')
  );
}

export function canCreateReplacementPlan(
  status: InboundReturnStatus,
  disposition: InboundReturnDisposition,
  recoveryStatus: InboundReturnRecoveryStatus,
  replacementPlanId: string | null | undefined,
): boolean {
  return (
    status === 'completed' &&
    disposition === 'replacement' &&
    !replacementPlanId &&
    ['awaiting_supplier', 'acknowledged', 'disputed'].includes(recoveryStatus)
  );
}

export function canReconcileReturnCredit(
  status: InboundReturnStatus,
  disposition: InboundReturnDisposition,
  recoveryStatus: InboundReturnRecoveryStatus,
  creditNoteInvoiceId: string | null | undefined,
): boolean {
  return (
    status === 'completed' &&
    disposition === 'credit' &&
    !creditNoteInvoiceId &&
    ['awaiting_supplier', 'acknowledged', 'disputed'].includes(recoveryStatus)
  );
}
