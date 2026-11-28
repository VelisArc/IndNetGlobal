import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ModelVersion } from './model-version.entity';

export enum ModelStatus {
  DRAFT = 'draft',
  STAGING = 'staging',
  PRODUCTION = 'production',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
}

export enum ModelType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  NLP = 'nlp',
  COMPUTER_VISION = 'computer_vision',
  TIME_SERIES = 'time_series',
  RECOMMENDATION = 'recommendation',
  REINFORCEMENT_LEARNING = 'reinforcement_learning',
  GENERATIVE = 'generative',
  CUSTOM = 'custom',
}

export enum ModelFramework {
  TENSORFLOW = 'tensorflow',
  PYTORCH = 'pytorch',
  SKLEARN = 'sklearn',
  XGBOOST = 'xgboost',
  LIGHTGBM = 'lightgbm',
  CATBOOST = 'catboost',
  KERAS = 'keras',
  ONNX = 'onnx',
  TENSORRT = 'tensorrt',
  HUGGINGFACE = 'huggingface',
  CUSTOM = 'custom',
}

@Entity('ml_models')
@Index(['organizationId', 'status'])
@Index(['name', 'version'])
@Index(['framework'])
export class Model {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('varchar', { length: 50 })
  version: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ModelType })
  type: ModelType;

  @Column({ type: 'enum', enum: ModelFramework })
  framework: ModelFramework;

  @Column({ type: 'enum', enum: ModelStatus, default: ModelStatus.DRAFT })
  status: ModelStatus;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  hyperparameters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  trainingConfig: TrainingConfig;

  @Column('jsonb', { nullable: true })
  evaluationMetrics: Record<string, number>;

  @Column('jsonb', { nullable: true })
  inputSchema: SchemaInfo;

  @Column('jsonb', { nullable: true })
  outputSchema: SchemaInfo;

  @Column('jsonb', { nullable: true })
  featureImportance: FeatureImportance[];

  @Column('jsonb', { nullable: true })
  explainability: ExplainabilityConfig;

  @Column('bigint', { default: 0 })
  modelSizeBytes: string;

  @Column('varchar', { length: 64 })
  modelHash: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  modelPath: string;

  @Column('jsonb', { nullable: true })
  artifactPaths: Record<string, string>;

  @Column('jsonb', { nullable: true })
  lineage: LineageInfo;

  @Column('jsonb', { nullable: true })
  governance: GovernanceInfo;

  @Column('jsonb', { nullable: true })
  compliance: ComplianceInfo;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ModelVersion, v => v.model)
  versions: ModelVersion[];
}

export interface TrainingConfig {
  optimizer: string;
  learningRate: number;
  batchSize: number;
  epochs: number;
  lossFunction: string;
  earlyStopping: boolean;
  validationSplit: number;
  distributedTraining: boolean;
  gpuCount: number;
  mixedPrecision: boolean;
}

export interface SchemaInfo {
  type: 'tabular' | 'image' | 'text' | 'audio' | 'video' | 'timeseries' | 'structured';
  features: FeatureInfo[];
  target?: FeatureInfo;
  preprocessing?: PreprocessingStep[];
}

export interface FeatureInfo {
  name: string;
  type: 'numeric' | 'categorical' | 'text' | 'image' | 'audio' | 'datetime' | 'boolean';
  nullable: boolean;
  description?: string;
  constraints?: Record<string, any>;
}

export interface PreprocessingStep {
  name: string;
  type: 'imputation' | 'encoding' | 'scaling' | 'feature_engineering' | 'dimensionality_reduction' | 'custom';
  parameters: Record<string, any>;
  columns: string[];
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  method: 'permutation' | 'shap' | 'gain' | 'split' | 'custom';
}

export interface ExplainabilityConfig {
  enabled: boolean;
  methods: ('shap' | 'lime' | 'integrated_gradients' | 'attention')[];
  sampleSize: number;
  baseline?: any;
}

export interface LineageInfo {
  parentModels: string[];
  datasetVersion: string;
  experimentRunId: string;
  pipelineRunId?: string;
  dataSources: string[];
  transformations: string[];
}

export interface GovernanceInfo {
  owner: string;
  reviewers: string[];
  approvalStatus: 'pending' | 'approved' | 'rejected';
  approvedAt?: Date;
  approvedBy?: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  dataClassification: 'public' | 'internal' | 'confidential' | 'restricted';
  retentionPolicy?: string;
}

export interface ComplianceInfo {
  regulations: string[];
  audits: AuditRecord[];
  certifications: string[];
  dataPrivacy: {
    pii: boolean;
    gdpr: boolean;
    ccpa: boolean;
    hipaa: boolean;
  };
}

export interface AuditRecord {
  id: string;
  auditor: string;
  date: Date;
  result: 'pass' | 'fail' | 'conditional';
  findings: string[];
  reportUrl?: string;
}
