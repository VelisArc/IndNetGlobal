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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Quote } from './quote.entity';

export enum ApprovalStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DELEGATED = 'delegated',
  ESCALATED = 'escalated',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum ApprovalType {
  PRICING = 'pricing',
  DISCOUNT = 'discount',
  TERMS = 'terms',
  CONFIGURATION = 'configuration',
  CREDIT_LIMIT = 'credit_limit',
  CONTRACT = 'contract',
  EXCEPTION = 'exception',
  WORKFLOW = 'workflow',
}

@Entity('cpq_approvals')
@Index(['organization_id', 'status'])
@Index(['quote_id', 'status'])
@Index(['approver_id', 'status'])
@Index(['organization_id', 'type', 'status'])
export class CpqApproval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'quote_id' })
  quote_id: string;

  @ManyToOne(() => Quote, (quote) => quote.approvals, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quote_id' })
  quote: Quote;

  @Column({ name: 'approval_number', length: 50 })
  approval_number: string;

  @Column({ type: 'enum', enum: ApprovalType })
  type: ApprovalType;

  @Column({ type: 'enum', enum: ApprovalStatus, default: ApprovalStatus.PENDING })
  status: ApprovalStatus;

  @Column({ name: 'title', length: 255 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'requested_by_id' })
  requested_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requested_by_id' })
  requested_by: User;

  @Column({ name: 'approver_id', nullable: true })
  approver_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approver_id' })
  approver: User;

  @Column({ name: 'approver_group', length: 100, nullable: true })
  approver_group: string;

  @Column({ name: 'approval_level', default: 1 })
  approval_level: number;

  @Column({ name: 'max_approval_level', default: 1 })
  max_approval_level: number;

  @Column({ name: 'previous_approval_id', nullable: true })
  previous_approval_id: string;

  @Column({ name: 'request_data', type: 'jsonb' })
  request_data: {
    current_value?: any;
    proposed_value?: any;
    difference?: any;
    impact_analysis?: {
      margin_impact?: number;
      revenue_impact?: number;
      compliance_risk?: 'low' | 'medium' | 'high';
    };
    justification?: string;
    supporting_documents?: string[];
  };

  @Column({ name: 'approval_criteria', type: 'jsonb', nullable: true })
  approval_criteria: {
    minimum_margin_percentage?: number;
    maximum_discount_percentage?: number;
    required_approvers?: string[];
    approval_threshold?: number;
    auto_approve_conditions?: Record<string, any>;
  };

  @Column({ name: 'decision_data', type: 'jsonb', nullable: true })
  decision_data: {
    approved_value?: any;
    comments?: string;
    conditions?: string[];
    next_steps?: string[];
    rejection_reason?: string;
  };

  @Column({ name: 'delegated_to_id', nullable: true })
  delegated_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'delegated_to_id' })
  delegated_to: User;

  @Column({ name: 'delegated_at', nullable: true })
  delegated_at: Date;

  @Column({ name: 'delegation_reason', type: 'text', nullable: true })
  delegation_reason: string;

  @Column({ name: 'escalated_to_id', nullable: true })
  escalated_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'escalated_to_id' })
  escalated_to: User;

  @Column({ name: 'escalated_at', nullable: true })
  escalated_at: Date;

  @Column({ name: 'escalation_reason', type: 'text', nullable: true })
  escalation_reason: string;

  @Column({ name: 'due_date', nullable: true })
  due_date: Date;

  @Column({ name: 'responded_at', nullable: true })
  responded_at: Date;

  @Column({ name: 'reminder_sent_at', nullable: true })
  reminder_sent_at: Date;

  @Column({ name: 'reminder_count', default: 0 })
  reminder_count: number;

  @Column({ name: 'workflow_instance_id', nullable: true })
  workflow_instance_id: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
