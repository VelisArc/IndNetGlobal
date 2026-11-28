import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Contract } from './contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ObligationType {
  DELIVERY = 'delivery',
  PAYMENT = 'payment',
  REPORTING = 'reporting',
  COMPLIANCE = 'compliance',
  INSURANCE = 'insurance',
  CERTIFICATION = 'certification',
  AUDIT = 'audit',
  NOTIFICATION = 'notification',
  PERFORMANCE = 'performance',
  RENEWAL = 'renewal',
  TERMINATION = 'termination',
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
  CUSTOM = 'custom',
}

@Entity('contract_obligations')
@Index(['contractId', 'status'])
@Index(['organizationId', 'status'])
@Index(['assigneeId', 'status'])
@Index(['dueDate', 'status'])
@Index(['type', 'status'])
export class ContractObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ObligationType })
  type: ObligationType;

  @Column({ type: 'enum', enum: ObligationStatus, default: ObligationStatus.PENDING })
  status: ObligationStatus;

  @Column({ type: 'enum', enum: ObligationFrequency, default: ObligationFrequency.ONE_TIME })
  frequency: ObligationFrequency;

  @Column({ type: 'jsonb', nullable: true })
  customSchedule: {
    cronExpression?: string;
    timezone?: string;
    startDate?: Date;
    endDate?: Date;
    occurrences?: number;
  };

  @Column({ type: 'date' })
  dueDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  completionEvidence: {
    description: string;
    attachments?: string[];
    verifiedById?: string;
    verifiedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  acceptanceCriteria: Array<{
    criterion: string;
    met: boolean;
    evidence?: string;
  }>;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  value: number;

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  penalties: Array<{
    trigger: 'late' | 'non_compliance' | 'quality' | 'sla_breach';
    type: 'fixed' | 'percentage' | 'liquidated_damages';
    amount: number;
    currency: string;
    cap?: number;
    description: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  incentives: Array<{
    trigger: 'early' | 'quality' | 'sla_exceed' | 'innovation';
    type: 'fixed' | 'percentage' | 'bonus';
    amount: number;
    currency: string;
    description: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Array<{
    obligationId: string;
    type: 'blocked_by' | 'blocks' | 'related_to';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  notifications: {
    enabled: boolean;
    reminders: Array<{
      beforeDays: number;
      channels: string[];
      recipients: string[];
    }>;
    escalation: {
      enabled: boolean;
      levels: Array<{
        afterDays: number;
        recipients: string[];
        channels: string[];
      }>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    riskLevel?: 'low' | 'medium' | 'high' | 'critical';
    clauseReference?: string;
    relatedObligations?: string[];
    responsibleTeam?: string;
    evidenceRequired?: boolean;
    evidenceTypes?: string[];
    progress?: number;
    actualValue?: number;
    evidence?: Array<{ type: string; url: string; description: string; uploadedAt: string }>;
    notes?: string;
  };

  @ManyToOne(() => Contract, (contract) => contract.obligations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
