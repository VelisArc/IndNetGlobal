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

export enum AccessRequestType {
  READ = 'read',
  WRITE = 'write',
  EXPORT = 'export',
  DELETE = 'delete',
  ADMIN = 'admin',
  TEMPORARY = 'temporary',
}

export enum AccessRequestStatus {
  PENDING = 'pending',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  COMPLETED = 'completed',
}

export enum AccessRequestUrgency {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  EMERGENCY = 'emergency',
}

@Entity('dg_data_access_requests')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'requester_id'])
@Index(['organization_id', 'data_classification_id'])
@Index(['requested_access_from', 'requested_access_until'])
export class DataAccessRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'request_number', length: 50 })
  request_number: string;

  @Column({ name: 'requester_id' })
  requester_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requester_id' })
  requester: User;

  @Column({ name: 'requester_role', length: 100 })
  requester_role: string;

  @Column({ name: 'requester_department', length: 100, nullable: true })
  requester_department: string;

  @Column({ name: 'requester_manager_id', nullable: true })
  requester_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'requester_manager_id' })
  requester_manager: User;

  @Column({ type: 'enum', enum: AccessRequestType })
  type: AccessRequestType;

  @Column({ type: 'enum', enum: AccessRequestStatus, default: AccessRequestStatus.PENDING })
  status: AccessRequestStatus;

  @Column({ type: 'enum', enum: AccessRequestUrgency, default: AccessRequestUrgency.NORMAL })
  urgency: AccessRequestUrgency;

  @Column({ name: 'data_classification_id', nullable: true })
  data_classification_id: string;

  @Column({ name: 'system_name', length: 255 })
  system_name: string;

  @Column({ name: 'entity_name', length: 255 })
  entity_name: string;

  @Column({ name: 'field_names', type: 'simple-array', nullable: true })
  field_names: string[];

  @Column({ name: 'filter_conditions', type: 'jsonb', nullable: true })
  filter_conditions: Record<string, any>;

  @Column({ name: 'business_justification', type: 'text' })
  business_justification: string;

  @Column({ name: 'use_case_description', type: 'text', nullable: true })
  use_case_description: string;

  @Column({ name: 'requested_access_from', type: 'date' })
  requested_access_from: Date;

  @Column({ name: 'requested_access_until', type: 'date', nullable: true })
  requested_access_until: Date;

  @Column({ name: 'approved_access_from', type: 'date', nullable: true })
  approved_access_from: Date;

  @Column({ name: 'approved_access_until', type: 'date', nullable: true })
  approved_access_until: Date;

  @Column({ name: 'approved_by_id', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ name: 'approved_at', nullable: true })
  approved_at: Date;

  @Column({ name: 'approval_conditions', type: 'jsonb', nullable: true })
  approval_conditions: {
    requires_mfa?: boolean;
    requires_audit_log?: boolean;
    allowed_ips?: string[];
    time_restrictions?: { start: string; end: string; timezone: string };
    geographic_restrictions?: string[];
    data_masking_required?: boolean;
    export_restrictions?: 'none' | 'limited' | 'prohibited';
    sharing_restrictions?: 'none' | 'internal_only' | 'prohibited';
    conditions?: Array<{ type: string; parameters?: Record<string, any>; reason?: string }>;
    requiredApprovals?: string[];
  };

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ name: 'rejected_by_id', nullable: true })
  rejected_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'rejected_by_id' })
  rejected_by: User;

  @Column({ name: 'rejected_at', nullable: true })
  rejected_at: Date;

  @Column({ name: 'revoked_by_id', nullable: true })
  revoked_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'revoked_by_id' })
  revoked_by: User;

  @Column({ name: 'revoked_at', nullable: true })
  revoked_at: Date;

  @Column({ name: 'revocation_reason', type: 'text', nullable: true })
  revocation_reason: string;

  @Column({ name: 'access_granted_at', nullable: true })
  access_granted_at: Date;

  @Column({ name: 'access_revoked_at', nullable: true })
  access_revoked_at: Date;

  @Column({ name: 'actual_access_from', nullable: true })
  actual_access_from: Date;

  @Column({ name: 'actual_access_until', nullable: true })
  actual_access_until: Date;

  @Column({ name: 'usage_logs', type: 'jsonb', nullable: true })
  usage_logs: Array<{
    timestamp: Date;
    action: string;
    records_accessed: number;
    ip_address: string;
    user_agent: string;
  }>;

  @Column({ name: 'compliance_tags', type: 'simple-array', nullable: true })
  compliance_tags: string[];

  @Column({ name: 'requires_training', default: false })
  requires_training: boolean;

  @Column({ name: 'training_completed_at', nullable: true })
  training_completed_at: Date;

  @Column({ name: 'nda_signed', default: false })
  nda_signed: boolean;

  @Column({ name: 'nda_signed_at', nullable: true })
  nda_signed_at: Date;

  @Column({ name: 'nda_document_id', nullable: true })
  nda_document_id: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
