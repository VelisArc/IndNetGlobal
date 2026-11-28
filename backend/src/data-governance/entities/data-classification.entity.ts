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

export enum ClassificationLevel {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
  TOP_SECRET = 'top_secret',
}

export enum ClassificationCategory {
  PERSONAL = 'personal',
  FINANCIAL = 'financial',
  HEALTH = 'health',
  LEGAL = 'legal',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  CUSTOMER = 'customer',
  EMPLOYEE = 'employee',
  VENDOR = 'vendor',
  SYSTEM = 'system',
}

@Entity('dg_data_classifications')
@Index(['organization_id', 'level'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'system_name', 'entity_name'])
export class DataClassification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ClassificationLevel })
  level: ClassificationLevel;

  @Column({ type: 'enum', enum: ClassificationCategory })
  category: ClassificationCategory;

  @Column({ name: 'system_name', length: 255 })
  system_name: string;

  @Column({ name: 'entity_name', length: 255 })
  entity_name: string;

  @Column({ name: 'field_name', length: 255, nullable: true })
  field_name: string;

  @Column({ name: 'data_type', length: 100, nullable: true })
  data_type: string;

  @Column({ name: 'pii_type', length: 100, nullable: true })
  pii_type: string;

  @Column({ name: 'contains_pii', default: false })
  contains_pii: boolean;

  @Column({ name: 'contains_phi', default: false })
  contains_phi: boolean;

  @Column({ name: 'contains_pci', default: false })
  contains_pci: boolean;

  @Column({ name: 'contains_credentials', default: false })
  contains_credentials: boolean;

  @Column({ name: 'retention_period_days', nullable: true })
  retention_period_days: number;

  @Column({ name: 'encryption_required', default: false })
  encryption_required: boolean;

  @Column({ name: 'masking_required', default: false })
  masking_required: boolean;

  @Column({ name: 'access_restrictions', type: 'jsonb', nullable: true })
  access_restrictions: {
    allowed_roles: string[];
    denied_roles: string[];
    requires_approval: boolean;
    approval_workflow_id?: string;
    geographic_restrictions?: string[];
    time_restrictions?: { start: string; end: string; timezone: string };
  };

  @Column({ name: 'handling_instructions', type: 'text', nullable: true })
  handling_instructions: string;

  @Column({ name: 'disposal_instructions', type: 'text', nullable: true })
  disposal_instructions: string;

  @Column({ name: 'sharing_restrictions', type: 'jsonb', nullable: true })
  sharing_restrictions: {
    internal_sharing: 'allowed' | 'restricted' | 'prohibited';
    external_sharing: 'allowed' | 'restricted' | 'prohibited';
    requires_agreement: boolean;
    allowed_recipients?: string[];
    prohibited_recipients?: string[];
  };

  @Column({ name: 'compliance_tags', type: 'simple-array', nullable: true })
  compliance_tags: string[];

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ name: 'business_criticality', length: 20, default: 'medium' })
  business_criticality: string;

  @Column({ name: 'data_owner_id', nullable: true })
  data_owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'data_owner_id' })
  data_owner: User;

  @Column({ name: 'data_steward_id', nullable: true })
  data_steward_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'data_steward_id' })
  data_steward: User;

  @Column({ name: 'classified_by_id' })
  classified_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'classified_by_id' })
  classified_by: User;

  @Column({ name: 'classified_at' })
  classified_at: Date;

  @Column({ name: 'reviewed_by_id', nullable: true })
  reviewed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewed_at: Date;

  @Column({ name: 'next_review_due_at', nullable: true })
  next_review_due_at: Date;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'auto_classification_rules', type: 'jsonb', nullable: true })
  auto_classification_rules: Array<{
    field_pattern: string;
    value_pattern: string;
    confidence: number;
  }>;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}