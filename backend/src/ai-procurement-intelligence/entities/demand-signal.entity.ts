import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum DemandSignalSource {
  HISTORICAL_SALES = 'historical_sales',
  PURCHASE_ORDERS = 'purchase_orders',
  INVENTORY_MOVEMENTS = 'inventory_movements',
  MARKET_INTELLIGENCE = 'market_intelligence',
  SUPPLIER_FEEDBACK = 'supplier_feedback',
  CUSTOMER_ORDERS = 'customer_orders',
  FORECAST = 'forecast',
  PROMOTIONAL = 'promotional',
  SEASONAL = 'seasonal',
  EXTERNAL = 'external',
}

export enum DemandSignalType {
  DEMAND_INCREASE = 'demand_increase',
  DEMAND_DECREASE = 'demand_decrease',
  DEMAND_SHIFT = 'demand_shift',
  NEW_DEMAND = 'new_demand',
  DEMAND_VOLATILITY = 'demand_volatility',
  STOCKOUT_RISK = 'stockout_risk',
  OVERSTOCK_RISK = 'overstock_risk',
}

export enum DemandSignalConfidence {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERY_HIGH = 'very_high',
}

@Entity('ai_demand_signals')
@Index(['organization_id', 'signal_type'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'signal_date'])
@Index(['organization_id', 'confidence'])
export class DemandSignal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'product_id', type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'signal_type', type: 'simple-enum', enum: DemandSignalType })
  signal_type: DemandSignalType;

  @Column({ name: 'source', type: 'simple-enum', enum: DemandSignalSource })
  source: DemandSignalSource;

  @Column({ name: 'signal_date', type: Date })
  signal_date: Date;

  @Column({ name: 'period_start', type: Date })
  period_start: Date;

  @Column({ name: 'period_end', type: Date })
  period_end: Date;

  @Column({ name: 'current_demand', type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_demand: number;

  @Column({ name: 'predicted_demand', type: 'decimal', precision: 18, scale: 4, default: 0 })
  predicted_demand: number;

  @Column({ name: 'baseline_demand', type: 'decimal', precision: 18, scale: 4, default: 0 })
  baseline_demand: number;

  @Column({ name: 'demand_change', type: 'decimal', precision: 18, scale: 4, default: 0 })
  demand_change: number;

  @Column({ name: 'demand_change_percentage', type: 'decimal', precision: 10, scale: 4, default: 0 })
  demand_change_percentage: number;

  @Column({ name: 'confidence', type: 'simple-enum', enum: DemandSignalConfidence })
  confidence: DemandSignalConfidence;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'signal_strength', type: 'decimal', precision: 5, scale: 4, default: 0 })
  signal_strength: number;

  @Column({ name: 'contributing_factors', type: 'simple-json', default: '[]' })
  contributing_factors: any[];

  @Column({ name: 'supporting_data', type: 'simple-json', default: '{}' })
  supporting_data: Record<string, any>;

  @Column({ name: 'affected_locations', type: 'simple-json', default: '[]' })
  affected_locations: any[];

  @Column({ name: 'affected_suppliers', type: 'simple-json', default: '[]' })
  affected_suppliers: any[];

  @Column({ name: 'recommended_actions', type: 'simple-json', default: '[]' })
  recommended_actions: any[];

  @Column({ name: 'urgency', type: 'varchar', length: 20, default: 'medium' })
  urgency: string;

  @Column({ name: 'time_horizon_days', type: 'int', default: 30 })
  time_horizon_days: number;

  @Column({ name: 'is_actioned', type: 'boolean', default: false })
  is_actioned: boolean;

  @Column({ name: 'actioned_by', type: 'uuid', nullable: true })
  actioned_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'actioned_by' })
  actioner: User;

  @Column({ name: 'actioned_at', type: Date, nullable: true })
  actioned_at: Date;

  @Column({ name: 'action_taken', type: 'text', nullable: true })
  action_taken: string;

  @Column({ name: 'outcome', type: 'simple-json', nullable: true })
  outcome: Record<string, any>;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
