import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum PlaybookType {
  ONBOARDING = 'onboarding',
  ADOPTION = 'adoption',
  RENEWAL = 'renewal',
  CHURN_PREVENTION = 'churn_prevention',
  EXPANSION = 'expansion',
  ADVOCACY = 'advocacy',
  SUPPORT = 'support',
}

export enum PlaybookStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum TriggerType {
  HEALTH_SCORE_CHANGE = 'health_score_change',
  CHURN_RISK_THRESHOLD = 'churn_risk_threshold',
  INACTIVITY_PERIOD = 'inactivity_period',
  CONTRACT_RENEWAL = 'contract_renewal',
  LOW_ADOPTION = 'low_adoption',
  NEGATIVE_SENTIMENT = 'negative_sentiment',
  SUPPORT_TICKET_SPIKE = 'support_ticket_spike',
  MANUAL = 'manual',
}

@Entity({ name: 'chs_success_playbook' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'playbook_type'])
export class SuccessPlaybook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: PlaybookType,
    name: 'playbook_type',
  })
  playbookType: PlaybookType;

  @Column({
    type: 'enum',
    enum: PlaybookStatus,
    name: 'status',
    default: PlaybookStatus.DRAFT,
  })
  status: PlaybookStatus;

  @Column({ type: 'jsonb', name: 'entry_conditions', default: '[]' })
  entryConditions: Array<{
    trigger: TriggerType;
    field: string;
    operator: 'gt' | 'lt' | 'eq' | 'contains' | 'not_contains';
    value: unknown;
  }>;

  @Column({ type: 'jsonb', name: 'steps', default: '[]' })
  steps: Array<{
    step_id: string;
    name: string;
    description: string;
    action_type: 'email' | 'call' | 'meeting' | 'task' | 'webhook' | 'api_call';
    assignee_role: string;
    due_days: number;
    template_id: string | null;
    is_automated: boolean;
  }>;

  @Column({ type: 'jsonb', name: 'exit_conditions', default: '[]' })
  exitConditions: Array<{
    field: string;
    operator: 'gt' | 'lt' | 'eq' | 'contains' | 'not_contains';
    value: unknown;
  }>;

  @Column({ type: 'int', name: 'default_duration_days', default: 30 })
  defaultDurationDays: number;

  @Column({ type: 'int', name: 'usage_count', default: 0 })
  usageCount: number;

  @Column({ type: 'float', name: 'success_rate', default: 0 })
  successRate: number; // 0-1

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @Column({ type: 'varchar', length: 200, name: 'created_by_name', nullable: true })
  createdByName: string | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
