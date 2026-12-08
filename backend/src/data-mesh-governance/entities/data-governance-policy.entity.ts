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

export enum DataGovernancePolicyType {
  DATA_CLASSIFICATION = 'data_classification',
  DATA_QUALITY = 'data_quality',
  DATA_ACCESS = 'data_access',
  DATA_RETENTION = 'data_retention',
  DATA_PRIVACY = 'data_privacy',
  DATA_SECURITY = 'data_security',
  DATA_LINEAGE = 'data_lineage',
  DATA_OWNERSHIP = 'data_ownership',
}

export enum DataGovernancePolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
}

export enum PolicyEnforcementLevel {
  NONE = 'none',
  WARN = 'warn',
  BLOCK = 'block',
  AUDIT = 'audit',
}

@Entity('data_governance_policies')
@Index(['organization_id', 'status'])
@Index(['policy_type'])
@Index(['enforcement_level'])
@Index(['created_at'])
export class DataGovernancePolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataGovernancePolicyType })
  policy_type: DataGovernancePolicyType;

  @Column({ type: 'enum', enum: DataGovernancePolicyStatus, default: DataGovernancePolicyStatus.DRAFT })
  status: DataGovernancePolicyStatus;

  @Column({ type: 'enum', enum: PolicyEnforcementLevel, default: PolicyEnforcementLevel.AUDIT })
  enforcement_level: PolicyEnforcementLevel;

  @Column({ type: 'jsonb', default: {} })
  rules: any;

  @Column({ type: 'jsonb', default: {} })
  conditions: any;

  @Column({ type: 'jsonb', default: {} })
  actions: any;

  @Column({ type: 'jsonb', default: [] })
  applicable_domains: string[];

  @Column({ type: 'jsonb', default: [] })
  applicable_roles: string[];

  @Column({ type: 'jsonb', default: [] })
  exemptions: any[];

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  reviewer_team: string;

  @Column({ type: 'integer', default: 0 })
  violation_count: number;

  @Column({ type: 'integer', default: 0 })
  waiver_count: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_reviewed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  next_review_due: Date;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('data_governance_violations')
@Index(['organization_id', 'policy_id'])
@Index(['severity'])
@Index(['created_at'])
export class DataGovernanceViolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'text' })
  violation_description: string;

  @Column({ type: 'varchar', default: 'medium' })
  severity: string;

  @Column({ type: 'text', nullable: true })
  data_asset: string;

  @Column({ type: 'text', nullable: true })
  domain: string;

  @Column({ type: 'jsonb', default: {} })
  context: any;

  @Column({ type: 'jsonb', default: {} })
  remediation: any;

  @Column({ type: 'varchar', default: 'open' })
  status: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @CreateDateColumn()
  created_at: Date;
}
