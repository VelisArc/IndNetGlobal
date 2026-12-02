import { InterventionType } from '../entities';

export interface CreateHealthInterventionDto {
  customer_id: string;
  customer_name?: string;
  intervention_type: InterventionType;
  title: string;
  description?: string;
  trigger_data?: Record<string, unknown>;
  playbook_id?: string;
  playbook_name?: string;
  step_number?: number;
  assigned_to?: string;
  assigned_to_name?: string;
  scheduled_at?: Date;
  due_at?: Date;
  channel?: string;
  metadata?: Record<string, unknown>;
}
