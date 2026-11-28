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
import { ModelRegistry } from './model-registry.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum AuditAction {
  MODEL_CREATED = 'model_created',
  MODEL_UPDATED = 'model_updated',
  MODEL_DELETED = 'model_deleted',
  MODEL_DEPLOYED = 'model_deployed',
  MODEL_PROMOTED = 'model_promoted',
  MODEL_ROLLED_BACK = 'model_rolled_back',
  MODEL_DEPRECATED = 'model_deprecated',
  MODEL_ARCHIVED = 'model_archived',
  VERSION_CREATED = 'version_created',
  VERSION_PROMOTED = 'version_promoted',
  CONFIG_CHANGED = 'config_changed',
  MONITORING_CONFIG_CHANGED = 'monitoring_config_changed',
  EXPLAINABILITY_GENERATED = 'explainability_generated',
  FAIRNESS_GENERATED = 'fairness_generated',
  ALERT_CREATED = 'alert_created',
  ALERT_ACKNOWLEDGED = 'alert_acknowledged',
  ALERT_RESOLVED = 'alert_resolved',
  ALERT_SUPPRESSED = 'alert_suppressed',
  DRIFT_DETECTED = 'drift_detected',
  PERFORMANCE_DEGRADED = 'performance_degraded',
  DATA_ACCESSED = 'data_accessed',
  PREDICTION_MADE = 'prediction_made',
  BATCH_PREDICTION_MADE = 'batch_prediction_made',
  EXPORT_REQUESTED = 'export_requested',
  ACCESS_GRANTED = 'access_granted',
  ACCESS_REVOKED = 'access_revoked',
  POLICY_VIOLATION = 'policy_violation',
  COMPLIANCE_CHECK = 'compliance_check',
  CUSTOM = 'custom',
}

export enum AuditSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('ai_governance_audit_log')
@Index(['modelId', 'action', 'timestamp'])
@Index(['organizationId', 'timestamp'])
@Index(['userId', 'timestamp'])
@Index(['traceId'])
export class ModelAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  modelId: string;

  @ManyToOne(() => ModelRegistry, (m) => m.auditLogs, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid', nullable: true })
  deploymentId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ length: 100, nullable: true })
  sessionId: string;

  @Column({ length: 100, nullable: true })
  traceId: string;

  @Column({ length: 100, nullable: true })
  spanId: string;

  @Column({
    type: 'enum',
    enum: AuditAction,
  })
  action: AuditAction;

  @Column({
    type: 'enum',
    enum: AuditSeverity,
    default: AuditSeverity.LOW,
  })
  severity: AuditSeverity;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  beforeState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  afterState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  diff: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  requestContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  responseContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'boolean', default: false })
  isComplianceRelevant: boolean;

  @Column({ type: 'jsonb', nullable: true })
  complianceFrameworks: string[];

  @Column({ type: 'boolean', default: false })
  isAnomalous: boolean;

  @Column({ type: 'jsonb', nullable: true })
  anomalyDetails: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

export enum PrivacyTechnique {
  DIFFERENTIAL_PRIVACY = 'differential_privacy',
  FEDERATED_LEARNING = 'federated_learning',
  SECURE_MULTI_PARTY_COMPUTATION = 'secure_multi_party_computation',
  HOMOMORPHIC_ENCRYPTION = 'homomorphic_encryption',
  K_ANONYMITY = 'k_anonymity',
  L_DIVERSITY = 'l_diversity',
  T_CLOSENESS = 't_closeness',
  DATA_MASKING = 'data_masking',
  DATA_PERTURBATION = 'data_perturbation',
  SYNTHETIC_DATA = 'synthetic_data',
  TOKENIZATION = 'tokenization',
  ENCRYPTION = 'encryption',
  ACCESS_CONTROL = 'access_control',
  CUSTOM = 'custom',
}

export enum PrivacyStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  FAILED = 'failed',
  EXPIRED = 'expired',
}

@Entity('ai_governance_privacy_record')
@Index(['modelId', 'technique', 'status'])
@Index(['organizationId', 'status'])
export class ModelPrivacyRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  modelId: string;

  @ManyToOne(() => ModelRegistry, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({
    type: 'enum',
    enum: PrivacyTechnique,
  })
  technique: PrivacyTechnique;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PrivacyStatus,
    default: PrivacyStatus.PENDING,
  })
  status: PrivacyStatus;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  privacyBudget: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  utilityMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskAssessment: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  complianceMapping: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  expiresAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export enum DataClassification {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
  TOP_SECRET = 'top_secret',
}

@Entity('ai_governance_data_catalog')
@Index(['organizationId', 'classification'])
@Index(['organizationId', 'dataSource'])
export class DataCatalogEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  dataSource: string;

  @Column({ length: 100, nullable: true })
  dataSourceType: string;

  @Column({ length: 100, nullable: true })
  schemaName: string;

  @Column({ length: 100, nullable: true })
  tableName: string;

  @Column({
    type: 'enum',
    enum: DataClassification,
    default: DataClassification.INTERNAL,
  })
  classification: DataClassification;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sampleData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  statistics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  qualityMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lineage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  complianceTags: string[];

  @Column({ type: 'jsonb', nullable: true })
  accessPolicies: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retentionPolicy: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @Column({ type: 'uuid', nullable: true })
  stewardId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_governance_model_data_lineage')
@Index(['modelId', 'dataCatalogEntryId'])
@Index(['modelId', 'stage'])
export class ModelDataLineage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => ModelRegistry)
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid' })
  dataCatalogEntryId: string;

  @ManyToOne(() => DataCatalogEntry)
  @JoinColumn({ name: 'data_catalog_entry_id' })
  dataCatalogEntry: DataCatalogEntry;

  @Column({ length: 50 })
  stage: string;

  @Column({ type: 'jsonb', nullable: true })
  transformation: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sampling: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  statistics: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  rowCount: number;

  @Column({ type: 'int', nullable: true })
  columnCount: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_governance_compliance_framework')
@Index(['organizationId', 'frameworkId'], { unique: true })
export class ComplianceFramework {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  frameworkId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, nullable: true })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  controls: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidenceMapping: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('ai_governance_compliance_assessment')
@Index(['modelId', 'frameworkId', 'status'])
@Index(['organizationId', 'frameworkId', 'status'])
export class ComplianceAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  modelId: string;

  @ManyToOne(() => ModelRegistry, { nullable: true })
  @JoinColumn({ name: 'model_id' })
  model: ModelRegistry;

  @Column({ type: 'uuid' })
  frameworkId: string;

  @ManyToOne(() => ComplianceFramework)
  @JoinColumn({ name: 'framework_id' })
  framework: ComplianceFramework;

  @Column({ length: 100 })
  status: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  overallScore: number;

  @Column({ type: 'jsonb', nullable: true })
  requirementResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  controlResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gaps: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  remediationPlan: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  assessedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  assessedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextAssessmentDue: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}