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
import { AutoMLModel } from '../../automl/entities/automl-model.entity';

export enum ExplainabilityMethod {
  SHAP = 'shap',
  LIME = 'lime',
  PERMUTATION = 'permutation',
  PDP = 'pdp',
  ICE = 'ice',
  ANCHOR = 'anchor',
  COUNTERFACTUAL = 'counterfactual',
  INTEGRATED_GRADIENTS = 'integrated_gradients',
  DEEP_LIFT = 'deep_lift',
  GRADIENT_SHAP = 'gradient_shap',
  FEATURE_INTERACTION = 'feature_interaction',
  DECISION_TREE_SURROGATE = 'decision_tree_surrogate',
}

export enum ExplainabilityScope {
  GLOBAL = 'global',
  LOCAL = 'local',
  COHORT = 'cohort',
}

export enum ExplainabilityStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('ml_explainability_reports')
@Index(['organizationId', 'status'])
@Index(['modelId', 'method'])
export class ExplainabilityReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  modelId: string;

  @ManyToOne(() => AutoMLModel)
  @JoinColumn({ name: 'modelId' })
  model: AutoMLModel;

  @Column({
    type: 'enum',
    enum: ExplainabilityMethod,
  })
  method: ExplainabilityMethod;

  @Column({
    type: 'enum',
    enum: ExplainabilityScope,
    default: ExplainabilityScope.GLOBAL,
  })
  scope: ExplainabilityScope;

  @Column({
    type: 'enum',
    enum: ExplainabilityStatus,
    default: ExplainabilityStatus.PENDING,
  })
  status: ExplainabilityStatus;

  @Column({ type: 'jsonb', nullable: true })
  inputData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  inputDataSample: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  shapValues: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  limeExplanation: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  permutationImportance: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  pdpData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  iceData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  anchorRules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  counterfactuals: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  integratedGradients: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  featureInteractions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  surrogateModel: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  globalFeatureImportance: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  localExplanations: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  cohortExplanations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  visualizationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', nullable: true })
  computationTimeMs: number;

  @Column({ type: 'int', nullable: true })
  sampleSize: number;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}