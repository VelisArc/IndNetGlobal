import { InterventionType, InterventionStatus, InterventionOutcome } from '../entities';

export interface InterventionQueryDto {
  page?: number;
  limit?: number;
  status?: InterventionStatus;
  intervention_type?: InterventionType;
  outcome?: InterventionOutcome;
  assigned_to?: string;
  search?: string;
  overdue_only?: boolean;
}
