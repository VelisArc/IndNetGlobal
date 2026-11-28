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

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DELEGATED = 'delegated',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum ApprovalType {
  LEGAL = 'legal',
  FINANCE = 'finance',
  PROCUREMENT = 'procurement',
  SECURITY = 'security',
  COMPLIANCE = 'compliance',
  MANAGEMENT = 'management',
  EXECUTIVE = 'executive',
  CUSTOM = 'custom',
}

export enum ApprovalLevel {
  LEGAL = 1,
  FINANCE = 2,
  PROCUREMENT = 3,
  SECURITY = 4,
  MANAGEMENT = 5,
  EXECUTIVE = 6,
}

@Entity('contract_approvals')
@Index(['contractId', 'status'])
@Index(['approverId', 'status'])
@Index(['organizationId', 'status'])
export class ContractApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: ApprovalType })
  type: ApprovalType;

  @Column({ type: 'enum', enum: ApprovalStatus, default: ApprovalStatus.PENDING })
  status: ApprovalStatus;

  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  criteria: Array<{
    name: string;
    description: string;
    required: boolean;
    met?: boolean;
    evidence?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Array<{
    condition: string;
    required: boolean;
    status: 'pending' | 'met' | 'not_met';
  }>;

  @Column({ type: 'timestamp', nullable: true })
  dueDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'text', nullable: true })
  comments: string;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'jsonb', nullable: true })
  delegation: {
    delegatedToId: string;
    delegatedAt: Date;
    delegatedById: string;
    reason: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    estimatedHours?: number;
    actualHours?: number;
    approvers?: Array<{
      userId: string;
      order: number;
      status: ApprovalStatus;
      comments?: string;
      approvedAt?: string;
      isDelegate?: boolean;
      delegateUserId?: string;
    }>;
    currentApproverIndex?: number;
    requiredApprovals?: number;
    delegationAllowed?: boolean;
    rejectedById?: string;
    rejectedAt?: string;
  };

  @ManyToOne(() => Contract, (contract) => contract.approvals, { onDelete: 'CASCADE' })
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
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ type: 'uuid' })
  approverId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'delegated_to_id' })
  delegatedTo: User;

  @Column({ type: 'uuid', nullable: true })
  delegatedToId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
