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
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum BenchmarkType {
  INTERNAL = 'internal',
  INDUSTRY = 'industry',
  PEER_GROUP = 'peer_group',
  BEST_IN_CLASS = 'best_in_class',
  HISTORICAL = 'historical',
}

export enum BenchmarkMetric {
  SPEND_UNDER_MANAGEMENT = 'spend_under_management',
  CONTRACT_COMPLIANCE = 'contract_compliance',
  SUPPLIER_CONSOLIDATION = 'supplier_consolidation',
  PROCUREMENT_CYCLE_TIME = 'procurement_cycle_time',
  COST_REDUCTION = 'cost_reduction',
  SAVINGS_REALIZATION = 'savings_realization',
  MAVERICK_SPEND_RATE = 'maverick_spend_rate',
  TAIL_SPEND_RATE = 'tail_spend_rate',
  SUPPLIER_DIVERSITY = 'supplier_diversity',
  SUSTAINABLE_SPEND = 'sustainable_spend',
  DIGITAL_ADOPTION = 'digital_adoption',
  PROCESS_EFFICIENCY = 'process_efficiency',
  STAKEHOLDER_SATISFACTION = 'stakeholder_satisfaction',
  RISK_MANAGEMENT = 'risk_management',
  INNOVATION_CONTRIBUTION = 'innovation_contribution',
}

@Entity('ai_procurement_benchmarks')
@Index(['organization_id', 'benchmark_type'])
@Index(['organization_id', 'metric'])
@Index(['organization_id', 'category_id'])
export class ProcurementBenchmark {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'benchmark_type', type: 'simple-enum', enum: BenchmarkType })
  benchmark_type: BenchmarkType;

  @Column({ name: 'metric', type: 'simple-enum', enum: BenchmarkMetric })
  metric: BenchmarkMetric;

  @Column({ name: 'metric_name', type: 'varchar', length: 255 })
  metric_name: string;

  @Column({ name: 'current_value', type: 'decimal', precision: 10, scale: 4 })
  current_value: number;

  @Column({ name: 'benchmark_value', type: 'decimal', precision: 10, scale: 4 })
  benchmark_value: number;

  @Column({ name: 'percentile_rank', type: 'decimal', precision: 5, scale: 2, default: 0 })
  percentile_rank: number;

  @Column({ name: 'gap', type: 'decimal', precision: 10, scale: 4, default: 0 })
  gap: number;

  @Column({ name: 'gap_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  gap_percentage: number;

  @Column({ name: 'trend', type: 'varchar', length: 20, default: 'stable' })
  trend: string;

  @Column({ name: 'period', type: 'varchar', length: 20 })
  period: string;

  @Column({ name: 'peer_group', type: 'varchar', length: 100, nullable: true })
  peer_group: string;

  @Column({ name: 'industry', type: 'varchar', length: 100, nullable: true })
  industry: string;

  @Column({ name: 'region', type: 'varchar', length: 100, nullable: true })
  region: string;

  @Column({ name: 'company_size', type: 'varchar', length: 50, nullable: true })
  company_size: string;

  @Column({ name: 'data_source', type: 'varchar', length: 255 })
  data_source: string;

  @Column({ name: 'sample_size', type: 'int', default: 0 })
  sample_size: number;

  @Column({ name: 'confidence_level', type: 'decimal', precision: 5, scale: 2, default: 95 })
  confidence_level: number;

  @Column({ name: 'is_above_benchmark', type: 'boolean', default: false })
  is_above_benchmark: boolean;

  @Column({ name: 'improvement_potential', type: 'decimal', precision: 18, scale: 2, default: 0 })
  improvement_potential: number;

  @Column({ name: 'priority', type: 'varchar', length: 20, default: 'medium' })
  priority: string;

  @Column({ name: 'action_items', type: 'simple-json', default: '[]' })
  action_items: any[];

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