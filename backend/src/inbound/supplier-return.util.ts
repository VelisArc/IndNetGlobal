import { InboundReturnStatus } from './entities/supplier-return.entity';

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
