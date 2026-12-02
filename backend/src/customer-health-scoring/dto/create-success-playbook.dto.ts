import { PlaybookType, TriggerType } from '../entities';

export interface CreateSuccessPlaybookDto {
  name: string;
  description?: string;
  playbook_type: PlaybookType;
  entry_conditions?: Array<{
    trigger: TriggerType;
    field: string;
    operator: 'gt' | 'lt' | 'eq' | 'contains' | 'not_contains';
    value: unknown;
  }>;
  steps?: Array<{
    step_id: string;
    name: string;
    description: string;
    action_type: 'email' | 'call' | 'meeting' | 'task' | 'webhook' | 'api_call';
    assignee_role: string;
    due_days: number;
    template_id?: string | null;
    is_automated?: boolean;
  }>;
  exit_conditions?: Array<{
    field: string;
    operator: 'gt' | 'lt' | 'eq' | 'contains' | 'not_contains';
    value: unknown;
  }>;
  default_duration_days?: number;
  metadata?: Record<string, unknown>;
}
