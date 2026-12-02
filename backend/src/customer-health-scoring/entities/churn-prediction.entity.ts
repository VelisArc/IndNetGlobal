import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ChurnRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum PredictionModel {
  LOGISTIC_REGRESSION = 'logistic_regression',
  RANDOM_FOREST = 'random_forest',
  XGBOOST = 'xgboost',
  NEURAL_NETWORK = 'neural_network',
  ENSEMBLE = 'ensemble',
}

@Entity({ name: 'chs_churn_prediction' })
@Index(['organization_id', 'customer_id'], { unique: true, where: '"is_active" = true' })
@Index(['organization_id', 'risk_level'])
@Index(['organization_id', 'model_version'])
export class ChurnPrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'customer_id' })
  customerId: string;

  @Column({ type: 'varchar', length: 200, name: 'customer_name' })
  customerName: string;

  @Column({ type: 'float', name: 'churn_probability' })
  churnProbability: number; // 0-1

  @Column({
    type: 'enum',
    enum: ChurnRiskLevel,
    name: 'risk_level',
  })
  riskLevel: ChurnRiskLevel;

  @Column({
    type: 'enum',
    enum: PredictionModel,
    name: 'model',
  })
  model: PredictionModel;

  @Column({ type: 'varchar', length: 100, name: 'model_version' })
  modelVersion: string;

  @Column({ type: 'jsonb', name: 'feature_importance', default: '{}' })
  featureImportance: Record<string, number>;

  @Column({ type: 'jsonb', name: 'top_risk_drivers', default: '[]' })
  topRiskDrivers: string[];

  @Column({ type: 'jsonb', name: 'protective_factors', default: '[]' })
  protectiveFactors: string[];

  @Column({ type: 'jsonb', name: 'recommended_interventions', default: '[]' })
  recommendedInterventions: string[];

  @Column({ type: 'timestamp with time zone', name: 'predicted_churn_date', nullable: true })
  predictedChurnDate: Date | null;

  @Column({ type: 'float', name: 'expected_arr_at_risk', default: 0 })
  expectedArrAtRisk: number;

  @Column({ type: 'float', name: 'confidence_score', default: 0 })
  confidenceScore: number; // 0-1

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp with time zone', name: 'predicted_at' })
  predictedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
