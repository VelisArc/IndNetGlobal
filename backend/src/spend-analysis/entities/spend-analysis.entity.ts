import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SpendCategory {
  DIRECT_MATERIALS = 'direct_materials',
  INDIRECT_MATERIALS = 'indirect_materials',
  SERVICES = 'services',
  CAPEX = 'capex',
  MRO = 'mro',
  IT = 'it',
  MARKETING = 'marketing',
  TRAVEL = 'travel',
  FACILITIES = 'facilities',
  LOGISTICS = 'logistics',
  PROFESSIONAL_SERVICES = 'professional_services',
  TEMPORARY_LABOR = 'temporary_labor',
  UTILITIES = 'utilities',
  TELECOMMUNICATIONS = 'telecommunications',
  INSURANCE = 'insurance',
  OTHER = 'other',
}

export enum SpendAnalysisStatus {
  DRAFT = 'draft',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum SavingsOpportunityType {
  VOLUME_CONSOLIDATION = 'volume_consolidation',
  SUPPLIER_CONSOLIDATION = 'supplier_consolidation',
  SPECIFICATION_OPTIMIZATION = 'specification_optimization',
  PRICE_NEGOTIATION = 'price_negotiation',
  PAYMENT_TERMS = 'payment_terms',
  DEMAND_MANAGEMENT = 'demand_management',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  ALTERNATIVE_SOURCING = 'alternative_sourcing',
  CATALOG_MANAGEMENT = 'catalog_management',
  MAVERICK_SPEND = 'maverick_spend',
  TAIL_SPEND = 'tail_spend',
}

export enum SavingsStatus {
  IDENTIFIED = 'identified',
  VALIDATED = 'validated',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTED = 'implemented',
  REALIZED = 'realized',
  REJECTED = 'rejected',
  ON_HOLD = 'on_hold',
}

export enum CubeDimension {
  TIME = 'time',
  SUPPLIER = 'supplier',
  CATEGORY = 'category',
  SUBCATEGORY = 'subcategory',
  BU = 'business_unit',
  REGION = 'region',
  PLANT = 'plant',
  COST_CENTER = 'cost_center',
  PROJECT = 'project',
  CONTRACT = 'contract',
  PAYMENT_TERMS = 'payment_terms',
  CURRENCE = 'currency',
}

export enum CubeMeasure {
  SPEND_AMOUNT = 'spend_amount',
  TRANSACTION_COUNT = 'transaction_count',
  UNIQUE_SUPPLIERS = 'unique_suppliers',
  AVG_TRANSACTION_VALUE = 'avg_transaction_value',
  SPEND_PER_SUPPLIER = 'spend_per_supplier',
  SAVINGS_AMOUNT = 'savings_amount',
  SAVINGS_PERCENTAGE = 'savings_percentage',
  CONTRACT_COVERAGE = 'contract_coverage',
  MAVERICK_SPEND = 'maverick_spend',
  TAIL_SPEND = 'tail_spend',
  SUPPLIER_CONCENTRATION = 'supplier_concentration',
}

@Entity('spend_data_sources')
@Index(['organizationId', 'name'])
export class SpendDataSourceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  connection: {
    system: string;
    host?: string;
    database?: string;
    schema?: string;
    tables: string[];
    authentication: {
      type: 'basic' | 'oauth' | 'api_key' | 'certificate';
      credentials: Record<string, any>;
    };
    incrementalField?: string;
    timestampField?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  mapping: {
    spendAmount: string;
    transactionDate: string;
    supplierId: string;
    supplierName: string;
    category: string;
    subcategory?: string;
    bu?: string;
    region?: string;
    plant?: string;
    costCenter?: string;
    project?: string;
    contractId?: string;
    paymentTerms?: string;
    currency?: string;
    quantity?: string;
    unitPrice?: string;
    sku?: string;
    description?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  transformationRules: Array<{
    field: string;
    rule: 'uppercase' | 'lowercase' | 'trim' | 'replace' | 'lookup' | 'custom';
    parameters?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    enabled: boolean;
    frequency: 'hourly' | 'daily' | 'weekly' | 'monthly';
    cronExpression?: string;
    timezone: string;
    lookbackDays: number;
  };

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  lastSyncRecords: number;

  @Column({ nullable: true })
  lastSyncAt: Date;

  @Column({ nullable: true })
  lastSyncStatus: 'processing' | 'success' | 'failed' | 'partial';

  @Column({ type: 'text', nullable: true })
  lastSyncError: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('spend_transactions')
@Index(['organizationId', 'transactionDate'])
@Index(['organizationId', 'supplierId'])
@Index(['organizationId', 'category', 'subcategory'])
@Index(['organizationId', 'bu', 'region'])
@Index(['dataSourceId', 'externalId'])
export class SpendTransactionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  dataSourceId: string;

  @Column({ length: 100 })
  externalId: string;

  @Column({ type: 'date' })
  transactionDate: Date;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  spendAmount: number;

  @Column({ length: 100 })
  supplierId: string;

  @Column({ length: 255 })
  supplierName: string;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 100, nullable: true })
  subcategory: string;

  @Column({ length: 100, nullable: true })
  bu: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ length: 100, nullable: true })
  plant: string;

  @Column({ length: 100, nullable: true })
  costCenter: string;

  @Column({ length: 100, nullable: true })
  project: string;

  @Column({ length: 100, nullable: true })
  contractId: string;

  @Column({ length: 50, nullable: true })
  paymentTerms: string;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 6, nullable: true })
  quantity: number;

  @Column({ type: 'decimal', precision: 20, scale: 6, nullable: true })
  unitPrice: number;

  @Column({ length: 100, nullable: true })
  sku: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  rawData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  enrichedData: {
    supplierParent?: string;
    supplierTier?: number;
    supplierDiversity?: string[];
    categoryL1?: string;
    categoryL2?: string;
    categoryL3?: string;
    categoryL4?: string;
    unspcCode?: string;
    naicsCode?: string;
    contractType?: string;
    isMaverick?: boolean;
    isTailSpend?: boolean;
    savingsPotential?: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => SpendDataSourceEntity)
  @JoinColumn({ name: 'data_source_id' })
  dataSource: SpendDataSourceEntity;
}

@Entity('spend_analyses')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'periodStart', 'periodEnd'])
export class SpendAnalysisEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SpendAnalysisStatus, default: SpendAnalysisStatus.DRAFT })
  status: SpendAnalysisStatus;

  @Column({ type: 'date' })
  periodStart: Date;

  @Column({ type: 'date' })
  periodEnd: Date;

  @Column({ type: 'jsonb' })
  filters: {
    categories?: string[];
    suppliers?: string[];
    bus?: string[];
    regions?: string[];
    plants?: string[];
    costCenters?: string[];
    minSpend?: number;
    maxSpend?: number;
    currencies?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    cubeDimensions: CubeDimension[];
    cubeMeasures: CubeMeasure[];
    granularity: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
    baseCurrency: string;
    exchangeRateSource: string;
    exchangeRateDate: string;
    includeTax: boolean;
    includeFreight: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    totalSpend: number;
    transactionCount: number;
    uniqueSuppliers: number;
    topCategories: Array<{ category: string; spend: number; percentage: number }>;
    topSuppliers: Array<{ supplierId: string; supplierName: string; spend: number; percentage: number }>;
    spendByDimension: Record<string, any>;
    trends: Array<{ period: string; spend: number; changePct: number }>;
    savingsOpportunities: number;
    contractCoveragePct: number;
    maverickSpendPct: number;
    tailSpendPct: number;
    supplierConcentrationHhi: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  cubeData: {
    dimensions: string[];
    measures: string[];
    data: any[];
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => SavingsOpportunityEntity, o => o.analysis)
  opportunities: SavingsOpportunityEntity[];
}

@Entity('savings_opportunities')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['analysisId', 'status'])
export class SavingsOpportunityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  analysisId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SavingsOpportunityType })
  type: SavingsOpportunityType;

  @Column({ type: 'enum', enum: SavingsStatus, default: SavingsStatus.IDENTIFIED })
  status: SavingsStatus;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  estimatedAnnualSavings: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  estimatedSavingsPercentage: number;

  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  implementationCost: number;

  @Column({ type: 'int', nullable: true })
  paybackPeriodMonths: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  roiPercentage: number;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    categories?: string[];
    suppliers?: string[];
    bus?: string[];
    regions?: string[];
    contracts?: string[];
    skus?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  assumptions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supportingData: {
    baselineSpend: number;
    affectedSuppliers: number;
    affectedTransactions: number;
    volumeLeverage: number;
    priceBenchmark: number;
    marketDataSource?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  implementationPlan: {
    steps: Array<{
      step: number;
      description: string;
      owner: string;
      dueDate: string;
      dependencies?: string[];
      deliverables?: string[];
    }>;
    timelineMonths: number;
    resourcesRequired: string[];
    risks: Array<{ risk: string; likelihood: string; impact: string; mitigation: string }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  validation: {
    validatedBy: string;
    validatedAt: string;
    validationNotes: string;
    adjustedSavings: number;
    confidenceLevel: 'high' | 'medium' | 'low';
  };

  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  realizedSavings: number;

  @Column({ nullable: true })
  realizedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => SpendAnalysisEntity, a => a.opportunities)
  @JoinColumn({ name: 'analysis_id' })
  analysis: SpendAnalysisEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @OneToMany(() => SavingsTrackingEntity, t => t.opportunity)
  tracking: SavingsTrackingEntity[];
}

@Entity('savings_tracking')
@Index(['opportunityId', 'date'])
export class SavingsTrackingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  opportunityId: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  baselineSpend: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  actualSpend: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  savingsAchieved: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  savingsPercentage: number;

  @Column({ type: 'jsonb', nullable: true })
  varianceAnalysis: {
    volumeVariance: number;
    priceVariance: number;
    mixVariance: number;
    exchangeRateImpact: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  reportedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => SavingsOpportunityEntity, o => o.tracking)
  @JoinColumn({ name: 'opportunity_id' })
  opportunity: SavingsOpportunityEntity;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reported_by' })
  reportedBy: User;
}

@Entity('spend_cubes')
@Index(['organizationId', 'name'])
export class SpendCubeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  dimensions: Array<{
    name: string;
    type: CubeDimension;
    hierarchy?: Array<{ level: number; name: string; parent: string }>;
    attributes?: Record<string, string>;
  }>;

  @Column({ type: 'jsonb' })
  measures: Array<{
    name: string;
    type: CubeMeasure;
    aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'distinct_count';
    format?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  preAggregations: Array<{
    name: string;
    dimensions: string[];
    measures: string[];
    filters?: Record<string, any>;
    refreshSchedule?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  partitions: {
    strategy: 'time' | 'category' | 'supplier' | 'custom';
    partitionField: string;
    partitionCount: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  lastRefreshedAt: Date;

  @Column({ type: 'int', default: 0 })
  rowCount: number;

  @Column({ type: 'bigint', default: 0 })
  sizeBytes: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('spend_benchmarks')
@Index(['organizationId', 'category', 'region'])
export class SpendBenchmarkEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 100, nullable: true })
  subcategory: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ length: 100, nullable: true })
  industry: string;

  @Column({ length: 100, nullable: true })
  companySize: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  p10: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  p25: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  p50: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  p75: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  p90: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  mean: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  stdDev: number;

  @Column({ type: 'int' })
  sampleSize: number;

  @Column({ type: 'date' })
  asOfDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  source: {
    provider: string;
    reportName: string;
    year: number;
    methodology: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}

@Entity('spend_reports')
@Index(['organizationId', 'status'])
export class SpendReportEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['draft', 'scheduled', 'generating', 'completed', 'failed'], default: 'draft' })
  status: string;

  @Column({ type: 'jsonb' })
  template: {
    type: 'executive_summary' | 'category_deep_dive' | 'supplier_scorecard' | 'savings_tracker' | 'maverick_spend' | 'tail_spend' | 'contract_compliance' | 'custom';
    sections: Array<{
      id: string;
      title: string;
      type: 'kpi' | 'chart' | 'table' | 'text' | 'heatmap' | 'treemap' | 'waterfall';
      configuration: Record<string, any>;
      filters?: Record<string, any>;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
    cronExpression?: string;
    timezone: string;
    recipients: string[];
    format: 'pdf' | 'excel' | 'powerpoint' | 'html';
  };

  @Column({ type: 'jsonb', nullable: true })
  lastRun: {
    status: 'success' | 'failed';
    generatedAt: string;
    filePath?: string;
    error?: string;
    durationSeconds: number;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}

@Entity('spend_categories')
@Index(['organizationId', 'parentId'])
@Index(['organizationId', 'level'])
export class SpendCategoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  parentId: string;

  @Column({ type: 'int', default: 1 })
  level: number;

  @Column({ length: 50, nullable: true })
  unspcCode: string;

  @Column({ length: 50, nullable: true })
  naicsCode: string;

  @Column({ length: 50, nullable: true })
  unspscCode: string;

  @Column({ type: 'jsonb', nullable: true })
  attributes: {
    isDirect?: boolean;
    isStrategic?: boolean;
    riskLevel?: 'low' | 'medium' | 'high' | 'critical';
    typicalContractType?: string;
    typicalPaymentTerms?: string;
    benchmarkSource?: string;
  };

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => SpendCategoryEntity)
  @JoinColumn({ name: 'parent_id' })
  parent: SpendCategoryEntity;

  @OneToMany(() => SpendCategoryEntity, c => c.parent)
  children: SpendCategoryEntity[];

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;
}
