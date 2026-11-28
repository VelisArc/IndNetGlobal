import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CloudProvider {
  AWS = 'aws',
  AZURE = 'azure',
  GCP = 'gcp',
  ALIBABA = 'alibaba',
  ORACLE = 'oracle',
  IBM = 'ibm',
  DIGITALOCEAN = 'digitalocean',
  LINODE = 'linode',
  VULTR = 'vultr',
  HETZNER = 'hetzner',
  ON_PREMISE = 'on_premise',
  HYBRID = 'hybrid',
  MULTI_CLOUD = 'multi_cloud',
}

export enum ResourceType {
  COMPUTE = 'compute',
  STORAGE = 'storage',
  NETWORK = 'network',
  DATABASE = 'database',
  CONTAINER = 'container',
  SERVERLESS = 'serverless',
  CDN = 'cdn',
  DNS = 'dns',
  LOAD_BALANCER = 'load_balancer',
  MONITORING = 'monitoring',
  SECURITY = 'security',
  AI_ML = 'ai_ml',
  ANALYTICS = 'analytics',
  IOT = 'iot',
  BLOCKCHAIN = 'blockchain',
  QUANTUM = 'quantum',
  CUSTOM = 'custom',
}

export enum CostCategory {
  COMPUTE = 'compute',
  STORAGE = 'storage',
  NETWORK = 'network',
  DATABASE = 'database',
  SUPPORT = 'support',
  TAX = 'tax',
  DISCOUNT = 'discount',
  REFUND = 'refund',
  CREDIT = 'credit',
  ADJUSTMENT = 'adjustment',
  MARKETPLACE = 'marketplace',
  DATA_TRANSFER = 'data_transfer',
  BACKUP = 'backup',
  SNAPSHOT = 'snapshot',
  LICENSE = 'license',
  OTHER = 'other',
}

export enum OptimizationStatus {
  IDENTIFIED = 'identified',
  ANALYZING = 'analyzing',
  RECOMMENDED = 'recommended',
  APPROVED = 'approved',
  IMPLEMENTING = 'implementing',
  IMPLEMENTED = 'implemented',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum BudgetStatus {
  ACTIVE = 'active',
  EXCEEDED = 'exceeded',
  WARNING = 'warning',
  EXHAUSTED = 'exhausted',
  CLOSED = 'closed',
}

export enum AnomalySeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('fo_cloud_accounts')
@Index(['organization_id', 'provider', 'status'])
@Index(['account_id', 'organization_id'], { unique: true })
export class CloudAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  account_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'enum', enum: CloudProvider })
  provider: CloudProvider;

  @Column({ type: 'enum', enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'ERROR'], default: 'ACTIVE' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  credentials: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  permissions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  regions: string[];

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CloudResource, (r) => r.cloud_account)
  resources: CloudResource[];

  @OneToMany(() => CostEntry, (c) => c.cloud_account)
  cost_entries: CostEntry[];
}

@Entity('fo_cloud_resources')
@Index(['organization_id', 'cloud_account_id', 'resource_type'])
@Index(['resource_id', 'organization_id'], { unique: true })
@Index(['organization_id', 'tags'])
export class CloudResource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  cloud_account_id: string;

  @ManyToOne(() => CloudAccount, (ca) => ca.resources)
  @JoinColumn({ name: 'cloud_account_id' })
  cloud_account: CloudAccount;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  resource_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'enum', enum: ResourceType })
  resource_type: ResourceType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  region: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  zone: string;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  launched_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  terminated_at: Date;

  @Column({ type: 'enum', enum: ['RUNNING', 'STOPPED', 'TERMINATED', 'PENDING', 'ERROR'], default: 'PENDING' })
  state: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CostEntry, (c) => c.resource)
  cost_entries: CostEntry[];

  @OneToMany(() => OptimizationRecommendation, (o) => o.resource)
  optimizations: OptimizationRecommendation[];
}

@Entity('fo_cost_entries')
@Index(['organization_id', 'cloud_account_id', 'date'])
@Index(['organization_id', 'resource_id', 'date'])
@Index(['organization_id', 'cost_category', 'date'])
@Index(['organization_id', 'date'])
export class CostEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  cloud_account_id: string;

  @ManyToOne(() => CloudAccount, (ca) => ca.cost_entries)
  @JoinColumn({ name: 'cloud_account_id' })
  cloud_account: CloudAccount;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  resource_id: string;

  @ManyToOne(() => CloudResource, (r) => r.cost_entries, { nullable: true })
  @JoinColumn({ name: 'resource_id' })
  resource: CloudResource;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'enum', enum: CostCategory })
  cost_category: CostCategory;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  usage_quantity: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  usage_unit: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  total_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  amortized_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  blended_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  unblended_cost: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 1 })
  exchange_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  base_currency_cost: number;

  @Column({ type: 'jsonb', nullable: true })
  usage_details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fo_optimization_recommendations')
@Index(['organization_id', 'cloud_account_id', 'status'])
@Index(['organization_id', 'resource_id', 'status'])
@Index(['recommendation_id', 'organization_id'], { unique: true })
export class OptimizationRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  recommendation_id: string;

  @Column({ type: 'uuid' })
  @Index()
  cloud_account_id: string;

  @ManyToOne(() => CloudAccount)
  @JoinColumn({ name: 'cloud_account_id' })
  cloud_account: CloudAccount;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  resource_id: string;

  @ManyToOne(() => CloudResource, (r) => r.optimizations)
  @JoinColumn({ name: 'resource_id' })
  resource: CloudResource;

  @Column({ type: 'enum', enum: ['RIGHTSIZING', 'RESERVED_INSTANCES', 'SAVINGS_PLANS', 'SPOT_INSTANCES', 'STORAGE_TIERING', 'LIFECYCLE_POLICIES', 'NETWORK_OPTIMIZATION', 'DATABASE_OPTIMIZATION', 'CONTAINER_OPTIMIZATION', 'SERVERLESS_OPTIMIZATION', 'CACHE_OPTIMIZATION', 'CDN_OPTIMIZATION', 'IDLE_RESOURCE', 'OVER_PROVISIONED', 'UNDER_UTILIZED', 'SCHEDULE_OPTIMIZATION', 'CUSTOM'] })
  optimization_type: string;

  @Column({ type: 'enum', enum: OptimizationStatus, default: OptimizationStatus.IDENTIFIED })
  status: OptimizationStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_monthly_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_annual_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  implementation_cost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  roi_percentage: number;

  @Column({ type: 'int', default: 0 })
  payback_months: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'jsonb', nullable: true })
  current_configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommended_configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  implementation_steps: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  prerequisites: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  risks: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  identified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'identified_by_id' })
  identified_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  implemented_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fo_budgets')
@Index(['organization_id', 'cloud_account_id', 'status'])
@Index(['budget_code', 'organization_id'], { unique: true })
@Index(['period_start', 'period_end'])
export class Budget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  budget_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  cloud_account_id: string;

  @ManyToOne(() => CloudAccount, { nullable: true })
  @JoinColumn({ name: 'cloud_account_id' })
  cloud_account: CloudAccount;

  @Column({ type: 'enum', enum: BudgetStatus, default: BudgetStatus.ACTIVE })
  status: BudgetStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  budget_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  spent_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  forecasted_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  utilization_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 80 })
  warning_threshold: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 95 })
  critical_threshold: number;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  alerts_config: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('fo_cost_anomalies')
@Index(['organization_id', 'cloud_account_id', 'date'])
@Index(['anomaly_id', 'organization_id'], { unique: true })
@Index(['severity', 'status'])
export class CostAnomaly {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  anomaly_id: string;

  @Column({ type: 'uuid' })
  @Index()
  cloud_account_id: string;

  @ManyToOne(() => CloudAccount)
  @JoinColumn({ name: 'cloud_account_id' })
  cloud_account: CloudAccount;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  resource_id: string;

  @ManyToOne(() => CloudResource, { nullable: true })
  @JoinColumn({ name: 'resource_id' })
  resource: CloudResource;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  expected_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  actual_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  deviation_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  deviation_percentage: number;

  @Column({ type: 'enum', enum: AnomalySeverity })
  severity: AnomalySeverity;

  @Column({ type: 'enum', enum: ['DETECTED', 'INVESTIGATING', 'RESOLVED', 'FALSE_POSITIVE', 'IGNORED'], default: 'DETECTED' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  root_cause: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  contributing_factors: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommended_actions: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  detected_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'detected_by_id' })
  detected_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  resolved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by_id' })
  resolved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum ReportType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export enum ReportStatus {
  PENDING = 'pending',
  GENERATING = 'generating',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

@Entity('fo_cost_reports')
@Index(['organization_id', 'report_type', 'status'])
@Index(['report_code', 'organization_id'], { unique: true })
export class CostReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  report_code: string;

  @Column({ type: 'enum', enum: ReportType })
  report_type: ReportType;

  @Column({ type: 'enum', enum: ReportStatus, default: ReportStatus.PENDING })
  status: ReportStatus;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  charts: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  insights: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  generated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'generated_by_id' })
  generated_by: User;

  @Column({ type: 'timestamp', nullable: true })
  generated_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}