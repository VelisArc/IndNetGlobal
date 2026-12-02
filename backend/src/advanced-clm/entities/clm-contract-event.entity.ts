import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ClmContract } from './clm-contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ContractEventType {
  CREATED = 'created',
  VERSION_CREATED = 'version_created',
  SUBMITTED_FOR_REVIEW = 'submitted_for_review',
  REVIEW_STARTED = 'review_started',
  REVIEW_COMPLETED = 'review_completed',
  SUBMITTED_FOR_APPROVAL = 'submitted_for_approval',
  APPROVAL_STARTED = 'approval_started',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SENT_FOR_SIGNATURE = 'sent_for_signature',
  PARTIALLY_SIGNED = 'partially_signed',
  FULLY_SIGNED = 'fully_signed',
  EXECUTED = 'executed',
  ACTIVATED = 'activated',
  AMENDMENT_PROPOSED = 'amendment_proposed',
  AMENDMENT_APPROVED = 'amendment_approved',
  AMENDMENT_REJECTED = 'amendment_rejected',
  AMENDMENT_EXECUTED = 'amendment_executed',
  RENEWAL_INITIATED = 'renewal_initiated',
  RENEWAL_NEGOTIATING = 'renewal_negotiating',
  RENEWAL_APPROVED = 'renewal_approved',
  RENEWAL_REJECTED = 'renewal_rejected',
  RENEWAL_EXECUTED = 'renewal_executed',
  OBLIGATION_CREATED = 'obligation_created',
  OBLIGATION_DUE = 'obligation_due',
  OBLIGATION_COMPLETED = 'obligation_completed',
  OBLIGATION_OVERDUE = 'obligation_overdue',
  OBLIGATION_ESCALATED = 'obligation_escalated',
  MILESTONE_REACHED = 'milestone_reached',
  MILESTONE_DELAYED = 'milestone_delayed',
  MILESTONE_COMPLETED = 'milestone_completed',
  EXPIRY_WARNING = 'expiry_warning',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  ARCHIVED = 'archived',
  CUSTOM = 'custom',
}

export enum EventSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

@Entity('clm_contract_events')
@Index(['contractId', 'type'])
@Index(['contractId', 'createdAt'])
@Index(['organizationId', 'type'])
export class ClmContractEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: ContractEventType,
    default: ContractEventType.CUSTOM,
  })
  type: ContractEventType;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: EventSeverity,
    default: EventSeverity.INFO,
  })
  severity: EventSeverity;

  @Column({ type: 'uuid', nullable: true })
  triggeredById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'triggered_by_id' })
  triggeredBy: User;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    previousStatus: string | null;
    newStatus: string | null;
    changedFields: string[];
    relatedEntityType: string | null;
    relatedEntityId: string | null;
    customData: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    sent: boolean;
    channels: string[];
    recipients: Array<{ type: 'user' | 'team' | 'role'; identifier: string }>;
    sentAt: string | null;
    failures: Array<{ channel: string; error: string }>;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}