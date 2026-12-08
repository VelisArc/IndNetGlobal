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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DelegationRule } from './delegation-rule.entity';

export enum DelegationRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  EXECUTED = 'executed',
}

export enum DelegationRequestType {
  TEMPORARY_DELEGATION = 'temporary_delegation',
  PERMANENT_DELEGATION = 'permanent_delegation',
  EMERGENCY_DELEGATION = 'emergency_delegation',
  AUTHORITY_ESCALATION = 'authority_escalation',
}

@Entity('delegation_requests')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'requestNumber'], { unique: true })
@Index(['organizationId', 'delegatorId'])
@Index(['organizationId', 'delegateeId'])
@Index(['delegationRuleId'])
export class DelegationRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  requestNumber: string;

  @Column({ type: 'enum', enum: DelegationRequestType })
  @Index()
  requestType: DelegationRequestType;

  @Column({ type: 'enum', enum: DelegationRequestStatus, default: DelegationRequestStatus.PENDING })
  @Index()
  status: DelegationRequestStatus;

  @Column({ type: 'uuid' })
  @Index()
  delegationRuleId: string;

  @ManyToOne(() => DelegationRule)
  @JoinColumn({ name: 'delegationRuleId' })
  delegationRule: DelegationRule;

  @Column({ type: 'uuid' })
  @Index()
  delegatorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'delegatorId' })
  delegator: User;

  @Column({ type: 'uuid' })
  @Index()
  delegateeId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'delegateeId' })
  delegatee: User;

  @Column({ type: 'uuid', nullable: true })
  approverId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approverId' })
  approver: User;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  @Index()
  requestedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  effectiveFrom: Date;

  @Column({ type: 'timestamptz', nullable: true })
  effectiveTo: Date;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  delegatedLimitAmount: number;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'text' })
  businessJustification: string;

  @Column({ type: 'text', nullable: true })
  approvalNotes: string;

  @Column({ type: 'timestamptz', nullable: true })
  decidedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
