import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ContractEntity } from './contract.entity';

export enum ObligationType {
  DELIVERABLE = 'deliverable',
  PAYMENT = 'payment',
  REPORTING = 'reporting',
  COMPLIANCE = 'compliance',
  INSURANCE = 'insurance',
  CERTIFICATION = 'certification',
  AUDIT = 'audit',
  NOTIFICATION = 'notification',
  PERFORMANCE = 'performance',
  SLA = 'sla',
  MILESTONE = 'milestone',
  RENEWAL = 'renewal',
  TERMINATION = 'termination',
  CONFIDENTIALITY = 'confidentiality',
  DATA_PROTECTION = 'data_protection',
  CUSTOM = 'custom',
}

export enum ObligationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
  WAIVED = 'waived',
  CANCELLED = 'cancelled',
  ESCALATED = 'escalated',
}

export enum ObligationFrequency {
  ONE_TIME = 'one_time',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  ON_EVENT = 'on_event',
}

export interface ObligationDetails {
  description: string;
  acceptanceCriteria: string[];
  deliverables: Array<{
    name: string;
    format: string;
    dueDate: string;
    status: 'pending' | 'submitted' | 'approved' | 'rejected';
  }>;
  dependencies: string[];
  resources: string[];
  budget?: number;
}

export interface ObligationSchedule {
  frequency: ObligationFrequency;
  startDate: string;
  endDate?: string;
  timezone: string;
  businessDaysOnly: boolean;
  gracePeriodDays: number;
  reminderDays: number[];
}

export interface ObligationMetrics {
  completionRate: number;
  avgCompletionTime: number; // hours
  onTimeRate: number;
  qualityScore: number;
  escalationCount: number;
  lastCompletedAt?: string;
  nextDueAt?: string;
}

@Entity('contract_lifecycle_obligations')
@Index(['contractId', 'status'])
@Index(['contractId', 'type'])
@Index(['assigneeId', 'status'])
@Index(['dueDate'])
export class ContractObligationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_id' })
  contractId: string;

  @Column({ name: 'clause_id', nullable: true })
  clauseId: string;

  @Column({ name: 'obligation_type', type: 'enum', enum: ObligationType })
  type: ObligationType;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ObligationStatus, default: ObligationStatus.PENDING })
  status: ObligationStatus;

  @Column({ name: 'assignee_id' })
  assigneeId: string;

  @Column({ name: 'assignee_name' })
  assigneeName: string;

  @Column({ name: 'assignee_email' })
  assigneeEmail: string;

  @Column({ name: 'owner_id', nullable: true })
  ownerId: string;

  @Column({ name: 'owner_name', nullable: true })
  ownerName: string;

  @Column({ type: 'jsonb', nullable: true })
  details: ObligationDetails;

  @Column({ type: 'jsonb', nullable: true })
  schedule: ObligationSchedule;

  @Column({ name: 'due_date', type: 'timestamptz', nullable: true })
  dueDate: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metrics: ObligationMetrics;

  @Column({ name: 'priority', default: 'normal' })
  priority: 'low' | 'normal' | 'high' | 'urgent';

  @Column({ name: 'risk_level', default: 'low' })
  riskLevel: 'low' | 'medium' | 'high' | 'critical';

  @Column({ name: 'penalty_amount', type: 'decimal', precision: 15, scale: 2, default: 0 })
  penaltyAmount: number;

  @Column({ name: 'penalty_currency', default: 'USD' })
  penaltyCurrency: string;

  @Column({ name: 'escalation_path', type: 'jsonb', default: [] })
  escalationPath: Array<{
    level: number;
    assigneeId: string;
    assigneeName: string;
    triggerDaysOverdue: number;
    action: 'notify' | 'escalate' | 'auto_complete' | 'cancel';
  }>;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ContractEntity, (contract) => contract.obligations)
  @JoinColumn({ name: 'contract_id' })
  contract: ContractEntity;
}
