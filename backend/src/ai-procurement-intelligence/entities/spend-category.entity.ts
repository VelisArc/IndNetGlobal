import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { SpendAnalysis } from './spend-analysis.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { SpendTrend } from './spend-trend.entity';

export enum SpendCategoryLevel {
  LEVEL_1 = 1,
  LEVEL_2 = 2,
  LEVEL_3 = 3,
  LEVEL_4 = 4,
}

export enum SpendCategoryStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  UNDER_REVIEW = 'under_review',
  CONSOLIDATING = 'consolidating',
}

@Entity('ai_spend_categories')
@Index(['organization_id', 'level'])
@Index(['organization_id', 'parent_category_id'])
@Index(['organization_id', 'spend_amount'])
export class SpendCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'analysis_id', type: 'uuid' })
  analysis_id: string;

  @ManyToOne(() => SpendAnalysis, (analysis) => analysis.categories)
  @JoinColumn({ name: 'analysis_id' })
  analysis: SpendAnalysis;

  @Column({ name: 'category_code', type: 'varchar', length: 50 })
  category_code: string;

  @Column({ name: 'category_name', type: 'varchar', length: 255 })
  category_name: string;

  @Column({ name: 'level', type: 'simple-enum', enum: SpendCategoryLevel })
  level: SpendCategoryLevel;

  @Column({ name: 'parent_category_id', type: 'uuid', nullable: true })
  parent_category_id: string;

  @ManyToOne(() => SpendCategory, { nullable: true })
  @JoinColumn({ name: 'parent_category_id' })
  parent_category: SpendCategory;

  @OneToMany(() => SpendCategory, (cat) => cat.parent_category)
  child_categories: SpendCategory[];

  @Column({ name: 'spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  spend_amount: number;

  @Column({ name: 'spend_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  spend_percentage: number;

  @Column({ name: 'transaction_count', type: 'int', default: 0 })
  transaction_count: number;

  @Column({ name: 'supplier_count', type: 'int', default: 0 })
  supplier_count: number;

  @Column({ name: 'unique_suppliers', type: 'int', default: 0 })
  unique_suppliers: number;

  @Column({ name: 'avg_transaction_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  avg_transaction_value: number;

  @Column({ name: 'median_transaction_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  median_transaction_value: number;

  @Column({ name: 'contract_coverage_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  contract_coverage_percentage: number;

  @Column({ name: 'preferred_supplier_spend_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  preferred_supplier_spend_pct: number;

  @Column({ name: 'maverick_spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  maverick_spend_amount: number;

  @Column({ name: 'maverick_spend_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  maverick_spend_percentage: number;

  @Column({ name: 'tail_spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  tail_spend_amount: number;

  @Column({ name: 'tail_spend_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  tail_spend_percentage: number;

  @Column({ name: 'price_variance', type: 'decimal', precision: 10, scale: 4, default: 0 })
  price_variance: number;

  @Column({ name: 'price_trend', type: 'varchar', length: 20, default: 'stable' })
  price_trend: string;

  @Column({ name: 'supplier_concentration_hhi', type: 'decimal', precision: 10, scale: 4, default: 0 })
  supplier_concentration_hhi: number;

  @Column({ name: 'top_supplier_share', type: 'decimal', precision: 5, scale: 2, default: 0 })
  top_supplier_share: number;

  @Column({ name: 'top_3_supplier_share', type: 'decimal', precision: 5, scale: 2, default: 0 })
  top_3_supplier_share: number;

  @Column({ name: 'savings_potential', type: 'decimal', precision: 18, scale: 2, default: 0 })
  savings_potential: number;

  @Column({ name: 'savings_potential_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  savings_potential_percentage: number;

  @Column({ name: 'consolidation_potential', type: 'int', default: 0 })
  consolidation_potential: number;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ name: 'status', type: 'simple-enum', enum: SpendCategoryStatus, default: SpendCategoryStatus.ACTIVE })
  status: SpendCategoryStatus;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ name: 'unspc_code', type: 'varchar', length: 20, nullable: true })
  unspc_code: string;

  @Column({ name: 'unspc_description', type: 'varchar', length: 255, nullable: true })
  unspc_description: string;

  @Column({ name: 'is_strategic', type: 'boolean', default: false })
  is_strategic: boolean;

  @Column({ name: 'is_critical', type: 'boolean', default: false })
  is_critical: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @OneToMany(() => SpendTrend, (trend) => trend.category)
  trends: SpendTrend[];
}