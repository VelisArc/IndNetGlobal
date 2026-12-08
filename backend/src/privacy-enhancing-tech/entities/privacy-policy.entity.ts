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

export enum PrivacyTechnique {
  DIFFERENTIAL_PRIVACY = 'differential_privacy',
  K_ANONYMITY = 'k_anonymity',
  L_DIVERSITY = 'l_diversity',
  T_CLOSENESS = 't_closeness',
  HOMOMORPHIC_ENCRYPTION = 'homomorphic_encryption',
  SECURE_MULTI_PARTY_COMPUTATION = 'secure_multi_party_computation',
  TRUSTED_EXECUTION_ENVIRONMENT = 'trusted_execution_environment',
  FEDERATED_LEARNING = 'federated_learning',
  DATA_MASKING = 'data_masking',
  TOKENIZATION = 'tokenization',
  PSEUDONYMIZATION = 'pseudonymization',
}

export enum PrivacyPolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  DEPRECATED = 'deprecated',
}

export enum DataClassification {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
  TOP_SECRET = 'top_secret',
}

export enum ComplianceFramework {
  GDPR = 'gdpr',
  CCPA = 'ccpa',
  HIPAA = 'hipaa',
  SOC2 = 'soc2',
  ISO27001 = 'iso27001',
  PCI_DSS = 'pci_dss',
  NIST = 'nist',
}

@Entity('privacy_policies')
@Index(['organization_id', 'status'])
@Index(['privacy_technique'])
@Index(['data_classification'])
@Index(['created_at'])
export class PrivacyPolicy {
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

  @Column({ type: 'enum', enum: PrivacyTechnique })
  privacy_technique: PrivacyTechnique;

  @Column({ type: 'enum', enum: PrivacyPolicyStatus, default: PrivacyPolicyStatus.DRAFT })
  status: PrivacyPolicyStatus;

  @Column({ type: 'enum', enum: DataClassification })
  data_classification: DataClassification;

  @Column({ type: 'jsonb', default: [] })
  compliance_frameworks: ComplianceFramework[];

  @Column({ type: 'jsonb', default: {} })
  technique_config: any;

  @Column({ type: 'jsonb', default: {} })
  parameters: any;

  @Column({ type: 'jsonb', default: {} })
  data_attributes: any;

  @Column({ type: 'jsonb', default: [] })
  protected_fields: string[];

  @Column({ type: 'jsonb', default: [] })
  exempt_fields: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  privacy_budget: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  epsilon: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  delta: number;

  @Column({ type: 'integer', default: 0 })
  k_value: number;

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  reviewer_team: string;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'integer', default: 0 })
  application_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  utility_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  privacy_score: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_applied_at: Date;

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

@Entity('privacy_applications')
@Index(['organization_id', 'policy_id'])
@Index(['created_at'])
export class PrivacyApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'text', nullable: true })
  data_source: string;

  @Column({ type: 'jsonb', default: {} })
  input_data: any;

  @Column({ type: 'jsonb', default: {} })
  output_data: any;

  @Column({ type: 'jsonb', default: {} })
  metrics: any;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  privacy_loss: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  utility_preservation: number;

  @Column({ type: 'integer', default: 0 })
  records_processed: number;

  @Column({ type: 'integer', default: 0 })
  records_protected: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  applied_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
