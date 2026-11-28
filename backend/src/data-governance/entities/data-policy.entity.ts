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

export enum PolicyType {
  ACCESS_CONTROL = 'access_control',
  DATA_CLASSIFICATION = 'data_classification',
  DATA_QUALITY = 'data_quality',
  DATA_RETENTION = 'data_retention',
  DATA_SHARING = 'data_sharing',
  PRIVACY = 'privacy',
  COMPLIANCE = 'compliance',
  SECURITY = 'security',
  USAGE = 'usage',
}

export enum PolicyStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
  SUPERSEDED = 'superseded',
}

export enum PolicyScope {
  ORGANIZATION = 'organization',
  DEPARTMENT = 'department',
  SYSTEM = 'system',
  DATASET = 'dataset',
  FIELD = 'field',
  USER_ROLE = 'user_role',
  GEOGRAPHIC = 'geographic',
}

@Entity('dg_policies')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'scope'])
export class DataPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'policy_code', length: 50 })
  policy_code: string;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PolicyType })
  type: PolicyType;

  @Column({ type: 'enum', enum: PolicyStatus, default: PolicyStatus.DRAFT })
  status: PolicyStatus;

  @Column({ type: 'enum', enum: PolicyScope, default: PolicyScope.ORGANIZATION })
  scope: PolicyScope;

  @Column({ name: 'scope_value', length: 255, nullable: true })
  scope_value: string;

  @Column({ name: 'policy_rules', type: 'jsonb' })
  policy_rules: {
    conditions: Array<{
      field: string;
      operator: string;
      value: any;
      logicalOperator?: 'AND' | 'OR';
    }>;
    actions: Array<{
      type: 'allow' | 'deny' | 'require_approval' | 'mask' | 'encrypt' | 'audit' | 'notify' | 'transform';
      parameters: Record<string, any>;
    }>;
    exceptions?: Array<{
      condition: Record<string, any>;
      action: string;
      reason: string;
    }>;
  };

  @Column({ name: 'applicable_roles', type: 'simple-array', nullable: true })
  applicable_roles: string[];

  @Column({ name: 'applicable_systems', type: 'simple-array', nullable: true })
  applicable_systems: string[];

  @Column({ name: 'applicable_data_classifications', type: 'simple-array', nullable: true })
  applicable_data_classifications: string[];

  @Column({ name: 'effective_from', type: 'date' })
  effective_from: Date;

  @Column({ name: 'effective_until', type: 'date', nullable: true })
  effective_until: Date;

  @Column({ name: 'review_frequency_days', default: 365 })
  review_frequency_days: number;

  @Column({ name: 'last_reviewed_at', nullable: true })
  last_reviewed_at: Date;

  @Column({ name: 'next_review_due_at', nullable: true })
  next_review_due_at: Date;

  @Column({ name: 'requires_acknowledgment', default: false })
  requires_acknowledgment: boolean;

  @Column({ name: 'acknowledged_by', type: 'simple-array', nullable: true })
  acknowledged_by: string[];

  @Column({ name: 'version', default: 1 })
  version: number;

  @Column({ name: 'supersedes_policy_id', nullable: true })
  supersedes_policy_id: string;

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'approved_by_id', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ name: 'approved_at', nullable: true })
  approved_at: Date;

  @Column({ name: 'compliance_frameworks', type: 'simple-array', nullable: true })
  compliance_frameworks: string[];

  @Column({ name: 'risk_level', length: 20, default: 'medium' })
  risk_level: string;

  @Column({ name: 'business_justification', type: 'text', nullable: true })
  business_justification: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}