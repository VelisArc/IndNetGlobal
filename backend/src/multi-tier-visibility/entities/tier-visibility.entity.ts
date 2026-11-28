import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum VisibilityScope {
  TIER_1 = 'tier_1',
  TIER_2 = 'tier_2',
  TIER_3 = 'tier_3',
  TIER_N = 'tier_n',
  FULL_CHAIN = 'full_chain',
  PRODUCT_SPECIFIC = 'product_specific',
  REGION_SPECIFIC = 'region_specific',
}

export enum VisibilityDepth {
  BASIC = 'basic', // Node identity, location, status
  OPERATIONAL = 'operational', // + capacity, lead times, inventory
  FINANCIAL = 'financial', // + pricing, margins, payment terms
  STRATEGIC = 'strategic', // + plans, investments, risk
  REAL_TIME = 'real_time', // + live tracking, IoT data
}

export interface TierVisibilityMetrics {
  nodesVisible: number;
  nodesTotal: number;
  visibilityPercentage: number;
  linksVisible: number;
  linksTotal: number;
  linkVisibilityPercentage: number;
  dataFreshness: {
    avgHoursSinceUpdate: number;
    maxHoursSinceUpdate: number;
    realTimeFeeds: number;
  };
  dataQuality: {
    completeness: number;
    accuracy: number;
    consistency: number;
  };
  coverageByTier: Record<string, {
    visible: number;
    total: number;
    percentage: number;
  }>;
  coverageByRegion: Record<string, {
    visible: number;
    total: number;
    percentage: number;
  }>;
  coverageByProduct: Record<string, {
    visible: number;
    total: number;
    percentage: number;
  }>;
}

export interface VisibilityGap {
  id: string;
  tier: string;
  region?: string;
  productCategory?: string;
  gapType: 'missing_nodes' | 'missing_links' | 'stale_data' | 'incomplete_data' | 'no_data_sharing';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  affectedNodes: string[];
  estimatedImpact: {
    riskIncrease: number;
    costIncrease: number;
    leadTimeIncrease: number;
  };
  recommendedActions: string[];
  priority: number;
}

export interface VisibilityImprovementPlan {
  id: string;
  name: string;
  targetGaps: string[];
  actions: Array<{
    action: string;
    responsibleParty: string;
    timeline: string;
    cost: number;
    dependencies: string[];
  }>;
  expectedOutcome: {
    visibilityIncrease: number;
    riskReduction: number;
    costSavings: number;
  };
  status: 'planned' | 'in_progress' | 'completed' | 'on_hold';
  progress: number;
}

@Entity('tier_visibility')
@Index(['organizationId', 'scope'])
@Index(['organizationId', 'status'])
export class TierVisibilityEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: VisibilityScope })
  scope: VisibilityScope;

  @Column({ type: 'enum', enum: VisibilityDepth, default: VisibilityDepth.BASIC })
  depth: VisibilityDepth;

  @Column({ name: 'target_tiers', type: 'jsonb', default: [] })
  targetTiers: string[];

  @Column({ name: 'target_regions', type: 'jsonb', default: [] })
  targetRegions: string[];

  @Column({ name: 'target_products', type: 'jsonb', default: [] })
  targetProducts: string[];

  @Column({ name: 'metrics', type: 'jsonb', nullable: true })
  metrics: TierVisibilityMetrics;

  @Column({ name: 'gaps', type: 'jsonb', default: [] })
  gaps: VisibilityGap[];

  @Column({ name: 'improvement_plans', type: 'jsonb', default: [] })
  improvementPlans: VisibilityImprovementPlan[];

  @Column({ name: 'data_sources', type: 'jsonb', default: [] })
  dataSources: Array<{
    source: string;
    type: string;
    coverage: string;
    frequency: string;
    cost: number;
  }>;

  @Column({ name: 'technology_stack', type: 'jsonb', default: [] })
  technologyStack: Array<{
    technology: string;
    purpose: string;
    maturity: 'pilot' | 'production' | 'legacy';
    vendor?: string;
  }>;

  @Column({ name: 'governance', type: 'jsonb', nullable: true })
  governance: {
    owner: string;
    steeringCommittee: string[];
    reviewFrequency: string;
    kpis: string[];
    escalationPath: string[];
  };

  @Column({ name: 'budget', type: 'decimal', precision: 15, scale: 2, default: 0 })
  budget: number;

  @Column({ name: 'actual_spend', type: 'decimal', precision: 15, scale: 2, default: 0 })
  actualSpend: number;

  @Column({ name: 'status', default: 'planning' })
  status: 'planning' | 'implementing' | 'operational' | 'optimizing' | 'paused';

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'target_completion', type: 'timestamptz', nullable: true })
  targetCompletion: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
