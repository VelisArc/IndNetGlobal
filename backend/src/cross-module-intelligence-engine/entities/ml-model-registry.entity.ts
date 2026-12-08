import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ml_model_registry')
@Index(['tenantId', 'status', 'deploymentStatus'])
@Index(['module', 'status'])
@Index(['modelType', 'status'])
export class MLModelRegistry {
  @PrimaryColumn('uuid')
  modelId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50 })
  modelType: string;

  @Column({ length: 50 })
  algorithm: string;

  @Column({ length: 100 })
  module: string;

  @Column('jsonb', { nullable: true })
  scenarios: string[];

  @Column({ length: 50, nullable: true })
  targetUnit: string;

  @Column('jsonb')
  configuration: any;

  @Column('jsonb', { nullable: true })
  hyperparameters: any;

  @Column('jsonb', { nullable: true })
  features: any[];

  @Column({ length: 20, default: 'draft' })
  status: string;

  @Column({ length: 20, default: 'not_deployed' })
  deploymentStatus: string;

  @Column({ length: 20, default: '1.0.0' })
  version: string;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  accuracy: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  precision: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  recall: number;

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  f1Score: number;

  @Column({ nullable: true })
  trainedAt: Date;

  @Column({ nullable: true })
  deployedAt: Date;

  @Column({ length: 100, nullable: true })
  trainedBy: string;

  @Column('jsonb', { nullable: true })
  trainingMetrics: any;

  @Column('jsonb', { nullable: true })
  driftMetrics: any;

  @Column({ default: 0 })
  predictionCount: number;

  @Column({ nullable: true })
  lastPredictionAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}