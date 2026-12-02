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
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum PriceOptimizationType {
  UNIT_PRICE = 'unit_price',
  VOLUME_DISCOUNT = 'volume_discount',
  PAYMENT_TERMS = 'payment_terms',
  BUNDLE_PRICING = 'bundle_pricing',
  CONTRACT_PRICING = 'contract_pricing',
  DYNAMIC_PRICING = 'dynamic_pricing',
  PROMOTIONAL = 'promotional',
  TOTAL_COST = 'total_cost',
}

export enum PriceOptimizationStatus {
  ANALYZING = 'analyzing',
  RECOMMENDED = 'recommended',
  NEGOTIATING = 'negotiating',
  APPROVED = 'approved',
  IMPLEMENTED = 'implemented',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum PriceStrategy {
  COST_PLUS = 'cost_plus',
  MARKET_BASED = 'market_based',
  VALUE_BASED = 'value_based',
  COMPETITIVE = 'competitive',
  PENETRATION = 'penetration',
  SKIMMING = 'skimming',
  PSYCHOLOGICAL = 'psychological',
  BUNDLE = 'bundle',
}

@Entity('ai_price_optimizations')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'type'])
export class PriceOptimization {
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

  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'type', type: 'simple-enum', enum: PriceOptimizationType })
  type: PriceOptimizationType;

  @Column({ name: 'status', type: 'simple-enum', enum: PriceOptimizationStatus, default: PriceOptimizationStatus.ANALYZING })
  status: PriceOptimizationStatus;

  @Column({ name: 'strategy', type: 'simple-enum', enum: PriceStrategy, nullable: true })
  strategy: PriceStrategy;

  @Column({ name: 'current_price', type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_price: number;

  @Column({ name: 'optimized_price', type: 'decimal', precision: 18, scale: 4, default: 0 })
  optimized_price: number;

  @Column({ name: 'target_price', type: 'decimal', precision: 18, scale: 4, default: 0 })
  target_price: number;

  @Column({ name: 'price_reduction', type: 'decimal', precision: 18, scale: 4, default: 0 })
  price_reduction: number;

  @Column({ name: 'price_reduction_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  price_reduction_percentage: number;

  @Column({ name: 'annual_volume', type: 'decimal', precision: 18, scale: 4, default: 0 })
  annual_volume: number;

  @Column({ name: 'annual_spend', type: 'decimal', precision: 18, scale: 2, default: 0 })
  annual_spend: number;

  @Column({ name: 'estimated_annual_savings', type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_annual_savings: number;

  @Column({ name: 'cost_breakdown', type: 'simple-json', default: '{}' })
  cost_breakdown: Record<string, any>;

  @Column({ name: 'market_price_range', type: 'simple-json', default: '{}' })
  market_price_range: Record<string, any>;

  @Column({ name: 'competitor_prices', type: 'simple-json', default: '[]' })
  competitor_prices: any[];

  @Column({ name: 'price_elasticity', type: 'decimal', precision: 5, scale: 4, nullable: true })
  price_elasticity: number;

  @Column({ name: 'volume_discount_tiers', type: 'simple-json', default: '[]' })
  volume_discount_tiers: any[];

  @Column({ name: 'payment_terms_options', type: 'simple-json', default: '[]' })
  payment_terms_options: any[];

  @Column({ name: 'total_cost_analysis', type: 'simple-json', default: '{}' })
  total_cost_analysis: Record<string, any>;

  @Column({ name: 'should_cost_model', type: 'simple-json', default: '{}' })
  should_cost_model: Record<string, any>;

  @Column({ name: 'negotiation_levers', type: 'simple-json', default: '[]' })
  negotiation_levers: any[];

  @Column({ name: 'risk_factors', type: 'simple-json', default: '[]' })
  risk_factors: any[];

  @Column({ name: 'implementation_complexity', type: 'varchar', length: 20, default: 'medium' })
  implementation_complexity: string;

  @Column({ name: 'timeline_weeks', type: 'int', default: 0 })
  timeline_weeks: number;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approved_at: Date;

  @Column({ name: 'implemented_price', type: 'decimal', precision: 18, scale: 4, nullable: true })
  implemented_price: number;

  @Column({ name: 'implemented_at', type: Date, nullable: true })
  implemented_at: Date;

  @Column({ name: 'actual_savings', type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_savings: number;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}