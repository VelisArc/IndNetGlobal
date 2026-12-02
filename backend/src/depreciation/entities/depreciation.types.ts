/**
 * Shared value types for the fixed-asset module, kept apart from the entity
 * files so the pure depreciation maths can import them without decorators.
 */

export const ASSET_STATUSES = [
  'active',
  'under_construction',
  'idle',
  'impaired',
  'disposed',
  'written_off',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const DEPRECIATION_METHODS = [
  'straight_line',
  'declining_balance',
  'units_of_production',
  'none',
] as const;
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

export const RUN_STATUSES = ['draft', 'posted', 'reversed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];