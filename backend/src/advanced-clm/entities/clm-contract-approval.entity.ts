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

export enum ApprovalType {
  LEGAL = 'legal',
  FINANCIAL = 'financial',
  COMMERCIAL = 'commercial',
  TECHNICAL = 'technical',
  COMPLIANCE = 'compliance',
  RISK = 'risk',
  EXECUTIVE = 'executive',
  BOARD = 'board',
  REGULATORY = 'regulatory',
  CUSTOM = 'custom',
}

export enum ApprovalStatus {
  PENDING = 'pending',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CONDITIONAL = 'conditional',
  WITHDRAWN = 'withdrawn',
  EXPIRED = 'expired',
}

@Entity('clm_contract_approvals')
@Index(['contractId', 'status'])
@Index(['approverId', 'status'])
export class ClmContractApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.approvals, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: ApprovalType,
    default: ApprovalType.CUSTOM,
  })
  type: ApprovalType;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'int', default: 1 })
  order: number;

  @Column({
    type: 'simple-enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
  })
  status: ApprovalStatus;

  @Column({ type: 'uuid', nullable: true })
  approverId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ type: 'uuid', nullable: true })
  delegatedToId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'delegated_to_id' })
  delegatedTo: User;

  @Column({ type: Date, nullable: true })
  requestedAt: Date;

  @Column({ type: Date, nullable: true })
  dueDate: Date;

  @Column({ type: Date, nullable: true })
  decidedAt: Date;

  @Column({ type: 'text', nullable: true })
  decisionComment: string;

  @Column({ type: 'simple-json', default: '{}' })
  conditions: Array<{
    id: string;
    description: string;
    status: 'pending' | 'met' | 'waived';
    evidence: string | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    startedAt: string | null;
    completedAt: string | null;
    durationHours: number | null;
    reviewerNotes: string | null;
    checklist: Array<{
      item: string;
      status: 'pass' | 'fail' | 'na';
      comment: string | null;
    }>;
    documentsReviewed: Array<{
      name: string;
      url: string;
      version: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  delegation: {
    allowed: boolean;
    delegatedAt: string | null;
    delegatedBy: string | null;
    reason: string | null;
    expiresAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    onRequest: { channels: string[] };
    onDue: { channels: string[] };
    onOverdue: { channels: string[] };
    onDecide: { channels: string[] };
    reminderIntervalHours: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}