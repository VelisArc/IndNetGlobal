export { ProcurementSavingsInitiative } from './procurement-savings-initiative.entity';
export {
  ProcurementSavingsRealization,
  REALIZATION_STATUSES,
  type RealizationStatus,
} from './procurement-savings-realization.entity';
export {
  ProcurementShouldCostStudy,
  SHOULD_COST_STATUSES,
  type ShouldCostStatus,
} from './procurement-should-cost-study.entity';

// Re-export enums from math util for convenience
export {
  SAVINGS_CATEGORIES,
  SAVINGS_STATUSES,
  SAVINGS_TYPES,
  SAVINGS_PRIORITIES,
  SAVINGS_RECURRENCES,
  REALIZATION_STATUSES as REALIZATION_STATUSES_ENUM,
  SHOULD_COST_STATUSES as SHOULD_COST_STATUSES_ENUM,
} from '../procurement-savings-math.util';
export type {
  SavingsCategory,
  SavingsStatus,
  SavingsType,
  SavingsPriority,
  SavingsRecurrence,
  RealizationStatus as RealizationStatusType,
  ShouldCostStatus as ShouldCostStatusType,
} from '../procurement-savings-math.util';
