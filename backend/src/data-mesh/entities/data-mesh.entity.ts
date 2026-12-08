import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum DataProductStatus {
  DRAFT = 'draft',
  PROPOSED = 'proposed',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum DataProductType {
  DATASET = 'dataset',
  API = 'api',
  STREAM = 'stream',
  ML_FEATURE = 'ml_feature',
  REPORT = 'report',
  DASHBOARD = 'dashboard',
  MODEL = 'model',
  COMPOSITE = 'composite',
}

export enum DataContractStatus {
  DRAFT = 'draft',
  PROPOSED = 'proposed',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum DataDomainStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
}

export enum AccessRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum DataQualityDimension {
  COMPLETENESS = 'completeness',
  ACCURACY = 'accuracy',
  CONSISTENCY = 'consistency',
  TIMELINESS = 'timeliness',
  VALIDITY = 'validity',
  UNIQUENESS = 'uniqueness',
}

@Entity('data_mesh_domains')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
export class DataMeshDomain {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  displayName: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({
    type: 'enum',
    enum: DataDomainStatus,
    default: DataDomainStatus.ACTIVE,
  })
  status: DataDomainStatus;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  ownerId: string;

  @Column({ type: 'jsonb', nullable: true })
  ownership: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  governance: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sla: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_products')
@Index(['organizationId', 'domainId', 'status'])
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'productType'])
@Index(['organizationId', 'status'])
export class DataProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  displayName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DataProductType,
  })
  productType: DataProductType;

  @Column({
    type: 'enum',
    enum: DataProductStatus,
    default: DataProductStatus.DRAFT,
  })
  status: DataProductStatus;

  @Column({ type: 'varchar', length: 50, default: '1.0.0' })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sampleData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  documentation: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  accessInfo: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pricing: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sla: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  qualityMetrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lineage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  consumers: Record<string, any>[];

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  domainId: string;

  @ManyToOne(() => DataMeshDomain, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'domain_id' })
  domain: DataMeshDomain;

  @Column({ type: 'uuid' })
  ownerId: string;

  @Column({ type: 'jsonb', nullable: true })
  ownership: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  deprecatedAt: Date;

  @Column({ type: 'text', nullable: true })
  deprecationReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => DataContract, (contract) => contract.dataProduct)
  contracts: DataContract[];

  @OneToMany(() => DataProductVersion, (version) => version.dataProduct)
  versions: DataProductVersion[];
}

@Entity('data_product_versions')
@Index(['dataProductId', 'version'])
@Index(['dataProductId', 'isCurrent'])
export class DataProductVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  dataProductId: string;

  @ManyToOne(() => DataProduct, (product) => product.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_product_id' })
  dataProduct: DataProduct;

  @Column({ type: 'varchar', length: 50 })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  changelog: string;

  @Column({ type: 'jsonb', nullable: true })
  breakingChanges: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isCurrent: boolean;

  @Column({ type: 'timestamp', nullable: true })
  releasedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  releasedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('data_contracts')
@Index(['organizationId', 'dataProductId', 'status'])
@Index(['organizationId', 'consumerId', 'status'])
@Index(['providerId', 'consumerId', 'status'])
export class DataContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DataContractStatus,
    default: DataContractStatus.DRAFT,
  })
  status: DataContractStatus;

  @Column({ type: 'varchar', length: 50, default: '1.0.0' })
  version: string;

  @Column({ type: 'jsonb' })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  semantics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  qualityRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sla: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  accessPolicy: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pricing: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  terms: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dataProductId: string;

  @ManyToOne(() => DataProduct, (product) => product.contracts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_product_id' })
  dataProduct: DataProduct;

  @Column({ type: 'uuid' })
  providerId: string;

  @Column({ type: 'uuid' })
  consumerId: string;

  @Column({ type: 'timestamp', nullable: true })
  effectiveFrom: Date;

  @Column({ type: 'timestamp', nullable: true })
  effectiveTo: Date;

  @Column({ type: 'timestamp', nullable: true })
  signedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  signedByProvider: string;

  @Column({ type: 'uuid', nullable: true })
  signedByConsumer: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_access_requests')
@Index(['organizationId', 'dataProductId', 'status'])
@Index(['organizationId', 'requesterId', 'status'])
@Index(['dataProductId', 'status'])
export class DataAccessRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  justification: string;

  @Column({
    type: 'enum',
    enum: AccessRequestStatus,
    default: AccessRequestStatus.PENDING,
  })
  status: AccessRequestStatus;

  @Column({ type: 'jsonb', nullable: true })
  requestedAccess: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  grantedAccess: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dataProductId: string;

  @ManyToOne(() => DataProduct, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_product_id' })
  dataProduct: DataProduct;

  @Column({ type: 'uuid' })
  requesterId: string;

  @Column({ type: 'uuid', nullable: true })
  reviewerId: string;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  revokedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  revokedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_quality_checks')
@Index(['organizationId', 'dataProductId', 'dimension'])
@Index(['dataProductId', 'executedAt'])
export class DataQualityCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DataQualityDimension,
  })
  dimension: DataQualityDimension;

  @Column({ type: 'jsonb' })
  rule: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  score: number;

  @Column({ type: 'boolean', default: false })
  passed: boolean;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dataProductId: string;

  @ManyToOne(() => DataProduct, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_product_id' })
  dataProduct: DataProduct;

  @Column({ type: 'uuid', nullable: true })
  checkRunId: string;

  @Column({ type: 'timestamp' })
  executedAt: Date;

  @Column({ type: 'int', default: 0 })
  executionTimeMs: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_quality_check_runs')
@Index(['organizationId', 'dataProductId', 'status'])
@Index(['dataProductId', 'startedAt'])
export class DataQualityCheckRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'jsonb', nullable: true })
  checks: string[];

  @Column({ type: 'varchar', length: 20, default: 'running' })
  status: string;

  @Column({ type: 'int', default: 0 })
  totalChecks: number;

  @Column({ type: 'int', default: 0 })
  passedChecks: number;

  @Column({ type: 'int', default: 0 })
  failedChecks: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  overallScore: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dataProductId: string;

  @ManyToOne(() => DataProduct, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'data_product_id' })
  dataProduct: DataProduct;

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_lineage_edges')
@Index(['organizationId', 'sourceId', 'sourceType'])
@Index(['organizationId', 'targetId', 'targetType'])
@Index(['organizationId', 'edgeType'])
export class DataLineageEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  sourceType: string;

  @Column({ type: 'varchar', length: 255 })
  sourceId: string;

  @Column({ type: 'varchar', length: 100 })
  targetType: string;

  @Column({ type: 'varchar', length: 255 })
  targetId: string;

  @Column({ type: 'varchar', length: 50 })
  edgeType: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transformation: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'timestamp', nullable: true })
  validFrom: Date;

  @Column({ type: 'timestamp', nullable: true })
  validTo: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_mesh_policies')
@Index(['organizationId', 'domainId', 'policyType'])
@Index(['organizationId', 'policyType'])
export class DataMeshPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  policyType: string;

  @Column({ type: 'jsonb' })
  rules: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isEnabled: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  domainId: string;

  @ManyToOne(() => DataMeshDomain, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'domain_id' })
  domain: DataMeshDomain;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('data_mesh_analytics')
@Index(['organizationId', 'date'])
@Index(['dataProductId', 'date'])
export class DataMeshAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  dataProductId: string;

  @Column({ type: 'int', default: 0 })
  totalProducts: number;

  @Column({ type: 'int', default: 0 })
  activeProducts: number;

  @Column({ type: 'int', default: 0 })
  totalContracts: number;

  @Column({ type: 'int', default: 0 })
  activeContracts: number;

  @Column({ type: 'int', default: 0 })
  accessRequests: number;

  @Column({ type: 'int', default: 0 })
  approvedRequests: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  averageQualityScore: number;

  @Column({ type: 'int', default: 0 })
  lineageEdges: number;

  @Column({ type: 'jsonb', nullable: true })
  byDomain: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  byType: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}