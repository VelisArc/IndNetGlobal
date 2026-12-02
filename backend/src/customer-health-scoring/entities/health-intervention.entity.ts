import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum InterventionType {
  EMAIL = 'email',
  CALL = 'call',
  MEETING = 'meeting',
  TASK = 'task',
  WEBHOOK = 'webhook',
  API_CALL = 'api_call',
  DISCOUNT_OFFER = 'discount_offer',
  TRAINING_SESSION = 'training_session',
  EXECUTIVE_SPONSOR = 'executive_sponsor',
}

export enum InterventionStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  OVERDUE = 'overdue',
}

export enum InterventionOutcome {
  POSITIVE = 'positive',
  NEUTRAL = 'neutral',
  NEGATIVE = 'negative',
  PENDING_FEEDBACK = 'pending_feedback',
}

@Entity({ name: 'chs_health_intervention' })
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'intervention_type'])
@Index(['organization_id', 'scheduled_at'])
export class HealthIntervention {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'customer_id' })
  customerId: string;

  @Column({ type: 'varchar', length: 200, name: 'customer_name' })
  customerName: string;

  @Column({
    type: 'enum',
    enum: InterventionType,
    name: 'intervention_type',
  })
  interventionType: InterventionType;

  @Column({
    type: 'enum',
    enum: InterventionStatus,
    name: 'status',
    default: InterventionStatus.PENDING,
  })
  status: InterventionStatus;

  @Column({ type: 'varchar', length: 500, name: 'title' })
  title: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'jsonb', name: 'trigger_data', default: '{}' })
  triggerData: Record<string, unknown>;

  @Column({ type: 'uuid', name: 'playbook_id', nullable: true })
  playbookId: string | null;

  @Column({ type: 'varchar', length: 200, name: 'playbook_name', nullable: true })
  playbookName: string | null;

  @Column({ type: 'int', name: 'step_number', nullable: true })
  stepNumber: number | null;

  @Column({ type: 'uuid', name: 'assigned_to', nullable: true })
  assignedTo: string | null;

  @Column({ type: 'varchar', length: 200, name: 'assigned_to_name', nullable: true })
  assignedToName: string | null;

  @Column({ type: 'timestamp with time zone', name: 'scheduled_at' })
  scheduledAt: Date;

  @Column({ type: 'timestamp with time zone', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'due_at' })
  dueAt: Date;

  @Column({ type: 'varchar', length: 100, name: 'channel', nullable: true })
  channel: string | null;

  @Column({ type: 'text', name: 'outcome_notes', nullable: true })
  outcomeNotes: string | null;

  @Column({
    type: 'enum',
    enum: InterventionOutcome,
    name: 'outcome',
    nullable: true,
  })
  outcome: InterventionOutcome | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
