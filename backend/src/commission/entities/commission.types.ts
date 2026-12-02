/**
 * Shared value types for the commission engine.
 *
 * Kept separate from the entity files so services and the pure maths module can
 * import them without pulling an entity (and its decorators) into the unit
 * test.
 */

/**
 * Revenue bases supported by the commission engine.
 *
 * Deliberately limited to what the CRM deal record actually stores: the deal
 * amount, its stage and its win probability. There is no collected-cash field on
 * a deal (payments are tracked against invoices in the payment module), so no
 * cash-collection basis is offered — inventing one would produce a payout that
 * cannot be traced back to a payment.
 */
export type CommissionBasis = 'gross_revenue' | 'weighted_revenue' | 'pipeline_value';
export type QuotaPeriod = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
export type StatementStatus = 'draft' | 'approved' | 'paid' | 'cancelled';
export type AdjustmentKind = 'credit' | 'debit';
export type PayoutMethod = 'bank_transfer' | 'payroll' | 'cheque' | 'upi' | 'other';
export type ClawbackStatus = 'open' | 'recovered' | 'waived' | 'written_off';

export const COMMISSION_BASES = [
  'gross_revenue',
  'weighted_revenue',
  'pipeline_value',
] as const;

export const QUOTA_PERIODS = ['monthly', 'quarterly', 'half_yearly', 'yearly'] as const;