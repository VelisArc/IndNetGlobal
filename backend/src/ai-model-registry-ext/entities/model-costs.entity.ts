import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import { ModelEntity } from '../../ai-model-registry/entities/model.entity';

export enum CostType {
  INFERENCE = 'inference',
  TRAINING = 'training',
  DEPLOYMENT = 'deployment',
  STORAGE = 'storage',
  DATA_PROCESSING = 'data_processing',
  INFRASTRUCTURE = 'infrastructure',
  EXTERNAL_API = 'external_api',
  OTHER = 'other',
}

export enum BillingPeriod {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

@Entity('model_cost_tracking')
@Index(['organization_id', 'model_id', 'cost_type', 'period_start'])
export class ModelCost {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'enum', enum: CostType })
  @Index()
  cost_type: CostType;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  amount_usd: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  quantity: number;

  @Column({ type: 'text', nullable: true })
  unit: string;

  @Column({ type: 'text', nullable: true })
  resource_id: string;

  @Column({ type: 'text', nullable: true })
  resource_type: string;

  @Column({ type: 'timestamp' })
  @Index()
  period_start: Date;

  @Column({ type: 'timestamp' })
  @Index()
  period_end: Date;

  @Column({ type: 'jsonb', nullable: true })
  cost_breakdown: {
    compute: number;
    storage: number;
    networking: number;
    api_calls: number;
    data_processing: number;
    overhead: number;
  };

  @Column({ type: 'text', nullable: true })
  billing_provider: string;

  @Column({ type: 'text', nullable: true })
  invoice_id: string;

  @Column({ type: 'text', nullable: true })
  transaction_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  predicted_cost_usd: number;

  @Column({ type: 'timestamp', nullable: true })
  predicted_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  forecast_config: {
    predicted_period_start: Date;
    predicted_period_end: Date;
    confidence_interval: [number, number];
    model_version: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}

@Entity('model_cost_optimization_recommendation')
@Index(['organization_id', 'model_id', 'status'])
export class CostOptimizationRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'text' })
  recommendation_type: string;

  @Column({ type: 'text' })
  category: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  potential_savings_usd: number;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  current_cost_usd: number;

  @Column({ type: 'jsonb' })
  recommendation: {
    action: string;
    current_config: Record<string, any>;
    recommended_config: Record<string, any>;
    implementation_steps: string[];
    estimated_impact: {
      cost_savings: number;
      performance_impact: number;
      implementation_effort: 'low' | 'medium' | 'high';
    };
    expected_roi_days: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'enum', enum: CostType, array: true })
  affected_cost_types: CostType[];

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'text', nullable: true })
  status: string;

  @Column({ type: 'text', nullable: true })
  applied_by: string;

  @Column({ type: 'timestamp', nullable: true })
  applied_at: Date;

  @Column({ type: 'text', nullable: true })
  result: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}

@Entity('model_pricing_tier')
@Index(['organization_id', 'model_id', 'effective_from'])
export class ModelPricingTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  model_id: string;

  @Column({ type: 'text', nullable: true })
  tier_name: string;

  @Column({ type: 'text' })
  pricing_model: string;

  @Column({ type: 'jsonb' })
  pricing_config: {
    base_price_usd: number;
    per_token_price_usd: number;
    per_inference_usd: number;
    tiered_pricing: Array<{
      threshold: number;
      price: number;
    }>;
    subscription_tier?: string;
    resource_limits: {
      max_concurrent_inferences: number;
      max_tokens_per_minute: number;
      max_memory_gb: number;
    };
  };

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  effective_from: Date;

  @Column({ type: 'timestamp', nullable: true })
  effective_to: Date;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'text', nullable: true })
  billing_cycle: string;

  @Column({ type: 'text', nullable: true })
  payment_terms: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => ModelEntity, { nullable: false })
  @JoinColumn({ name: 'model_id' })
  model: ModelEntity;
}