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
import { Organization } from '../../iam/entities/organization.entity';

export enum PricingStrategy {
  COST_PLUS = 'cost_plus',
  MARKET_BASED = 'market_based',
  COMPETITOR_BASED = 'competitor_based',
  DEMAND_BASED = 'demand_based',
  VALUE_BASED = 'value_based',
  PENETRATION = 'penetration',
  SKIMMING = 'skimming',
  DYNAMIC_REAL_TIME = 'dynamic_real_time',
}

export enum PriceRuleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
}

export enum PriceChangeType {
  PERCENTAGE = 'percentage',
  FIXED_AMOUNT = 'fixed_amount',
  ABSOLUTE_PRICE = 'absolute_price',
}

@Entity('pricing_rules')
@Index(['organization_id', 'status', 'strategy'])
@Index(['organization_id', 'product_category'])
@Index(['organization_id', 'effective_from'])
export class PricingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 150 })
  rule_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: PricingStrategy })
  strategy: PricingStrategy;

  @Column({ type: 'simple-enum', enum: PriceRuleStatus, default: PriceRuleStatus.DRAFT })
  status: PriceRuleStatus;

  @Column({ type: 'simple-json', nullable: true })
  product_scope: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  customer_scope: Record<string, any>;

  @Column({ type: 'simple-enum', enum: PriceChangeType })
  change_type: PriceChangeType;

  @Column({ type: 'decimal', precision: 12, scale: 4 })
  change_value: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  min_price: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  max_price: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  target_margin_percent: number;

  @Column({ type: Date })
  effective_from: Date;

  @Column({ type: Date, nullable: true })
  effective_to: Date;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'simple-json', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('price_recommendations')
@Index(['organization_id', 'product_id', 'status'])
@Index(['organization_id', 'recommended_at'])
@Index(['organization_id', 'confidence_score'])
export class PriceRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 100 })
  product_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  product_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_category: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  current_price: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  recommended_price: number;

  @Column({ type: 'simple-enum', enum: PriceChangeType })
  change_type: PriceChangeType;

  @Column({ type: 'decimal', precision: 12, scale: 4 })
  change_value: number;

  @Column({ type: 'int', nullable: true })
  change_percent: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'simple-json', nullable: true })
  reasoning: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  market_data: Record<string, any>;

  @Column({ type: 'varchar', length: 50, default: 'pending' })
  status: string;

  @Column({ type: Date })
  recommended_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'uuid', nullable: true })
  applied_by: string;

  @Column({ type: Date, nullable: true })
  applied_at: Date;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('price_competitor_snapshots')
@Index(['organization_id', 'competitor_name', 'product_id'])
@Index(['organization_id', 'captured_at'])
export class PriceCompetitorSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 150 })
  competitor_name: string;

  @Column({ type: 'varchar', length: 100 })
  product_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  product_name: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  price: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  currency: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_url: string;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @CreateDateColumn({ type: Date })
  captured_at: Date;
}

@Entity('price_change_logs')
@Index(['organization_id', 'product_id', 'changed_at'])
@Index(['organization_id', 'rule_id'])
export class PriceChangeLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 100 })
  product_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  rule_id: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  old_price: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  new_price: number;

  @Column({ type: 'simple-enum', enum: PriceChangeType })
  change_type: PriceChangeType;

  @Column({ type: 'decimal', precision: 12, scale: 4 })
  change_value: number;

  @Column({ type: 'int', nullable: true })
  change_percent: number;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'uuid', nullable: true })
  changed_by: string;

  @CreateDateColumn({ type: Date })
  changed_at: Date;
}
