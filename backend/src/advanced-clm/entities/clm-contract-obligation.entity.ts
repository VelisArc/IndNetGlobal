import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ClmContract } from './clm-contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ObligationType {
  DELIVERABLE = 'deliverable',
  PAYMENT = 'payment',
  REPORTING = 'reporting',
  COMPLIANCE = 'compliance',
  MEETING = 'meeting',
  REVIEW = 'review',
  APPROVAL = 'approval',
  NOTIFICATION = 'notification',
  MAINTENANCE = 'maintenance',
  SUPPORT = 'support',
  TRAINING = 'training',
  DOCUMENTATION = 'documentation',
  CERTIFICATION = 'certification',
  AUDIT = 'audit',
  INSURANCE = 'insurance',
  LICENSE = 'license',
  CUSTOM = 'custom',
}

export enum ObligationFrequency {
  ONE_TIME = 'one_time',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUALLY = 'semi_annually',
  ANNUALLY = 'annually',
  ON_DEMAND = 'on_demand',
  EVENT_DRIVEN = 'event_driven',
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

export enum ObligationPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('clm_contract_obligations')
@Index(['contractId', 'status'])
@Index(['contractId', 'dueDate'])
@Index(['assigneeId', 'status'])
export class ClmContractObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.obligations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ObligationType,
    default: ObligationType.CUSTOM,
  })
  type: ObligationType;

  @Column({
    type: 'simple-enum',
    enum: ObligationFrequency,
    default: ObligationFrequency.ONE_TIME,
  })
  frequency: ObligationFrequency;

  @Column({ type: 'text', nullable: true })
  customSchedule: string;

  @Column({ type: Date, nullable: true })
  startDate: Date;

  @Column({ type: Date, nullable: true })
  dueDate: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @Column({
    type: 'simple-enum',
    enum: ObligationStatus,
    default: ObligationStatus.PENDING,
  })
  status: ObligationStatus;

  @Column({
    type: 'simple-enum',
    enum: ObligationPriority,
    default: ObligationPriority.MEDIUM,
  })
  priority: ObligationPriority;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  responsiblePartyId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'responsible_party_id' })
  responsibleParty: User;

  @Column({ type: 'simple-json', default: '{}' })
  criteria: {
    acceptanceCriteria: string[];
    measurableTargets: Array<{
      metric: string;
      target: number;
      unit: string;
      operator: 'gte' | 'lte' | 'eq' | 'between';
    }>;
    deliverables: Array<{
      name: string;
      description: string;
      format: string;
      dueDate: string | null;
    }>;
    evidenceRequired: boolean;
    evidenceTypes: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  dependencies: {
    precedes: string[];
    follows: string[];
    blocks: string[];
    blockedBy: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  escalation: {
    enabled: boolean;
    levels: Array<{
      level: number;
      triggerAfterHours: number;
      notifyUsers: string[];
      notifyRoles: string[];
      action: 'notify' | 'reassign' | 'escalate_to_manager' | 'create_incident';
    }>;
    maxLevel: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    beforeDue: Array<{ hours: number; channels: string[] }>;
    onDue: { channels: string[] };
    afterDue: Array<{ hours: number; channels: string[] }>;
    onComplete: { channels: string[] };
    onEscalate: { channels: string[] };
  };

  @Column({ type: 'simple-json', default: '{}' })
  performance: {
    timesCompleted: number;
    timesOverdue: number;
    averageCompletionTimeHours: number;
    onTimeRate: number;
    lastCompletedAt: string | null;
    lastOverdueAt: string | null;
    trend: 'improving' | 'stable' | 'declining';
  };

  @Column({ type: 'simple-json', default: '{}' })
  financial: {
    penaltyAmount: number | null;
    penaltyCurrency: string | null;
    penaltyType: 'fixed' | 'daily' | 'percentage' | 'tiered';
    incentiveAmount: number | null;
    incentiveCurrency: string | null;
    costToFulfill: number | null;
    costCurrency: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compliance: {
    regulatoryReferences: Array<{
      regulation: string;
      section: string;
      requirement: string;
    }>;
    auditTrail: boolean;
    retentionPeriodYears: number;
    dataClassification: 'public' | 'internal' | 'confidential' | 'restricted';
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}