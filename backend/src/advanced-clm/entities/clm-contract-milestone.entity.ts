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

export enum MilestoneType {
  KICK_OFF = 'kick_off',
  DELIVERY = 'delivery',
  PAYMENT = 'payment',
  REVIEW = 'review',
  APPROVAL = 'approval',
  GO_LIVE = 'go_live',
  UAT = 'uat',
  TRAINING = 'training',
  DOCUMENTATION = 'documentation',
  TRANSITION = 'transition',
  PHASE_COMPLETE = 'phase_complete',
  RENEWAL = 'renewal',
  TERMINATION = 'termination',
  CUSTOM = 'custom',
}

export enum MilestoneStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DELAYED = 'delayed',
  AT_RISK = 'at_risk',
  CANCELLED = 'cancelled',
  SKIPPED = 'skipped',
}

@Entity('clm_contract_milestones')
@Index(['contractId', 'status'])
@Index(['contractId', 'plannedDate'])
@Index(['assigneeId', 'status'])
export class ClmContractMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.milestones, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: MilestoneType,
    default: MilestoneType.CUSTOM,
  })
  type: MilestoneType;

  @Column({ type: Date, nullable: true })
  plannedDate: Date;

  @Column({ type: Date, nullable: true })
  actualDate: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @Column({
    type: 'simple-enum',
    enum: MilestoneStatus,
    default: MilestoneStatus.NOT_STARTED,
  })
  status: MilestoneStatus;

  @Column({ type: 'int', default: 0 })
  completionPercentage: number;

  @Column({ type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ type: 'simple-json', default: '{}' })
  deliverables: Array<{
    id: string;
    name: string;
    description: string;
    type: string;
    status: 'pending' | 'in_review' | 'approved' | 'rejected';
    dueDate: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    reviewedBy: string | null;
    fileUrl: string | null;
    version: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  dependencies: {
    precedes: string[];
    follows: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  payment: {
    linked: boolean;
    amount: number | null;
    currency: string | null;
    paymentTerms: string | null;
    invoiceRequired: boolean;
    invoiceStatus: 'not_required' | 'pending' | 'submitted' | 'approved' | 'paid';
  };

  @Column({ type: 'simple-json', default: '{}' })
  risk: {
    level: 'low' | 'medium' | 'high' | 'critical';
    factors: string[];
    mitigationPlan: string | null;
    contingencyPlan: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    beforeDue: Array<{ days: number; channels: string[] }>;
    onDue: { channels: string[] };
    onComplete: { channels: string[] };
    onDelay: { channels: string[] };
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}