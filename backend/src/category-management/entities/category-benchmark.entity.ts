import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Category } from './category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum BenchmarkType {
  INTERNAL = 'internal',
  INDUSTRY = 'industry',
  PEER_GROUP = 'peer_group',
  BEST_IN_CLASS = 'best_in_class',
  HISTORICAL = 'historical',
  TARGET = 'target',
}

export enum BenchmarkMetric {
  SPEND_UNDER_MANAGEMENT = 'spend_under_management',
  CONTRACT_COVERAGE = 'contract_coverage',
  SUPPLIER_COUNT = 'supplier_count',
  MAVERICK_SPEND = 'maverick_spend',
  TAIL_SPEND = 'tail_spend',
  SAVINGS_RATE = 'savings_rate',
  COST_REDUCTION = 'cost_reduction',
  PROCUREMENT_CYCLE_TIME = 'procurement_cycle_time',
  PO_ACCURACY = 'po_accuracy',
  INVOICE_ACCURACY = 'invoice_accuracy',
  SUPPLIER_PERFORMANCE = 'supplier_performance',
  ON_TIME_DELIVERY = 'on_time_delivery',
  DEFECT_RATE = 'defect_rate',
  DISPUTE_RATE = 'dispute_rate',
  SUSTAINABILITY_SCORE = 'sustainability_score',
  DIVERSITY_SPEND = 'diversity_spend',
  INNOVATION_INDEX = 'innovation_index',
  STAKEHOLDER_SATISFACTION = 'stakeholder_satisfaction',
  PROCUREMENT_FTE_RATIO = 'procurement_fte_ratio',
  TECHNOLOGY_ADOPTION = 'technology_adoption',
  AUTOMATION_RATE = 'automation_rate',
  DIGITAL_MATURITY = 'digital_maturity',
}

export enum BenchmarkFrequency {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  AD_HOC = 'ad_hoc',
}

@Entity('category_benchmarks')
@Index(['organizationId', 'metric'])
@Index(['categoryId', 'metric'])
@Index(['type', 'metric'])
@Index(['organizationId', 'period'])
export class CategoryBenchmark {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.benchmarks)
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'varchar', length: 50 })
  metric: BenchmarkMetric;

  @Column({ type: 'varchar', length: 50 })
  type: BenchmarkType;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  currentValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  benchmarkValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  gapPercentage: number;

  @Column({ type: 'int', nullable: true })
  percentileRank: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  priority: string;

  @Column({ type: 'boolean', default: false })
  isAboveBenchmark: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  period: string;

  @Column({ type: 'varchar', length: 50, default: BenchmarkFrequency.ANNUAL })
  frequency: BenchmarkFrequency;

  @Column({ type: Date, nullable: true })
  benchmarkDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  source: {
    name: string;
    url?: string;
    reportTitle?: string;
    publicationDate?: string;
    geography?: string;
    industry?: string;
    companySize?: string;
    sampleSize?: number;
    methodology?: string;
    confidenceLevel?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  peerGroup: {
    name: string;
    criteria: any;
    memberCount: number;
    companies?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  trend: Array<{
    period: string;
    currentValue: number;
    benchmarkValue: number;
    gapPercentage: number;
    percentileRank: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  analysis: {
    rootCauses?: string[];
    improvementOpportunities?: any[];
    recommendedActions?: any[];
    investmentRequired?: number;
    expectedROI?: number;
    paybackPeriod?: number;
    riskLevel?: string;
    timeline?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  targets: Array<{
    period: string;
    targetValue: number;
    targetType: string;
    ownerId: string;
    status: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  improvementPlan: {
    initiatives?: string[];
    milestones?: any[];
    resources?: any[];
    budget?: number;
    sponsorId?: string;
    status?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}
