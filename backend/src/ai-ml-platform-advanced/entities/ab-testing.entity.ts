import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany, ManyToOne, JoinColumn } from 'typeorm';
import { ABTestVariant } from './ab-test-variant.entity';
import { ABTestAssignment } from './ab-test-assignment.entity';
import { ABTestMetric } from './ab-test-metric.entity';
// Sub-entities live in their own files and are re-exported here for the entity barrel.
export { ABTestVariant } from './ab-test-variant.entity';
export { ABTestAssignment } from './ab-test-assignment.entity';
export { ABTestMetric } from './ab-test-metric.entity';

export enum ABTestStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  STOPPED = 'stopped',
  ARCHIVED = 'archived',
}

export enum ABTestType {
  CHAMPION_CHALLENGER = 'champion_challenger',
  MULTI_VARIANT = 'multi_variant',
  BANDIT = 'bandit',
  FACTORIAL = 'factorial',
  SEQUENTIAL = 'sequential',
}

export enum TrafficAllocationStrategy {
  RANDOM = 'random',
  STICKY = 'sticky',
  CONTEXTUAL = 'contextual',
  THOMPSON_SAMPLING = 'thompson_sampling',
  UCB = 'ucb',
  EPSILON_GREEDY = 'epsilon_greedy',
}

export enum StatisticalTest {
  T_TEST = 't_test',
  Z_TEST = 'z_test',
  CHI_SQUARE = 'chi_square',
  MANN_WHITNEY = 'mann_whitney',
  WILCOXON = 'wilcoxon',
  KRUSKAL_WALLIS = 'kruskal_wallis',
  BAYESIAN = 'bayesian',
  SEQUENTIAL = 'sequential',
}

@Entity('ab_tests')
@Index(['name', 'organizationId'], { unique: true })
@Index(['status'])
@Index(['type'])
@Index(['createdBy', 'createdAt'])
@Index(['startDate', 'endDate'])
export class ABTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: ABTestType,
    default: ABTestType.CHAMPION_CHALLENGER,
  })
  type: ABTestType;

  @Column({
    type: 'enum',
    enum: ABTestStatus,
    default: ABTestStatus.DRAFT,
  })
  status: ABTestStatus;

  @Column({
    type: 'enum',
    enum: TrafficAllocationStrategy,
    default: TrafficAllocationStrategy.RANDOM,
  })
  allocationStrategy: TrafficAllocationStrategy;

  @Column({ type: 'jsonb', nullable: true })
  allocationConfig: {
    // For contextual bandits
    contextFeatures?: string[];
    explorationRate?: number;
    // For epsilon-greedy
    epsilon?: number;
    epsilonDecay?: number;
    minEpsilon?: number;
    // For UCB
    confidenceLevel?: number;
    // For Thompson Sampling
    priorAlpha?: number;
    priorBeta?: number;
  };

  @Column({ type: 'jsonb' })
  targeting: {
    audiences: Array<{
      id: string;
      name: string;
      conditions: Record<string, any>;
      percentage: number;
    }>;
    exclusionRules?: Array<{
      id: string;
      name: string;
      conditions: Record<string, any>;
    }>;
    trafficPercentage: number;
    consistentAssignment: boolean;
    assignmentUnit: 'user' | 'session' | 'request' | 'organization' | 'device';
  };

  @Column({ type: 'jsonb' })
  variants: Array<{
    id: string;
    name: string;
    description?: string;
    modelId?: string;
    modelVersionId?: string;
    config?: Record<string, any>;
    trafficPercentage: number;
    isControl: boolean;
  }>;

  @Column({ type: 'jsonb' })
  primaryMetric: {
    name: string;
    type: 'conversion' | 'revenue' | 'engagement' | 'retention' | 'custom';
    eventName: string;
    aggregation: 'sum' | 'mean' | 'median' | 'count' | 'rate' | 'percentile';
    percentile?: number;
    filters?: Record<string, any>;
    direction: 'increase' | 'decrease';
    minimumDetectableEffect: number;
  };

  @Column({ type: 'jsonb', default: [] })
  secondaryMetrics: Array<{
    name: string;
    type: 'conversion' | 'revenue' | 'engagement' | 'retention' | 'custom';
    eventName: string;
    aggregation: 'sum' | 'mean' | 'median' | 'count' | 'rate' | 'percentile';
    percentile?: number;
    filters?: Record<string, any>;
    direction: 'increase' | 'decrease';
  }>;

  @Column({ type: 'jsonb' })
  statisticalConfig: {
    test: StatisticalTest;
    significanceLevel: number;
    power: number;
    alternativeHypothesis: 'two_sided' | 'greater' | 'less';
    sequentialAnalysis?: {
      enabled: boolean;
      alphaSpendingFunction?: 'pocock' | 'obrien_fleming' | 'wang_tsiatis';
      maxInterimAnalyses?: number;
    };
    bayesianConfig?: {
      priorDistribution: 'beta' | 'normal' | 'gamma';
      priorParams: Record<string, number>;
      ropeWidth?: number;
      decisionThreshold: number;
    };
    multipleComparisonCorrection?: 'bonferroni' | 'holm' | 'hochberg' | 'benjamini_hochberg' | 'none';
  };

  @Column({ type: 'jsonb', nullable: true })
  stoppingRules: {
    maxDurationDays?: number;
    minSampleSizePerVariant?: number;
    maxSampleSizePerVariant?: number;
    earlyStoppingForEfficacy?: {
      enabled: boolean;
      threshold: number;
    };
    earlyStoppingForFutility?: {
      enabled: boolean;
      threshold: number;
    };
    earlyStoppingForSafety?: {
      enabled: boolean;
      guardrailMetrics: Array<{
        metricName: string;
        threshold: number;
        direction: 'increase' | 'decrease';
      }>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  segmentation: {
    enabled: boolean;
    segments: Array<{
      id: string;
      name: string;
      definition: Record<string, any>;
      analyzeSeparately: boolean;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    status: 'not_started' | 'running' | 'completed' | 'inconclusive';
    winnerVariantId?: string;
    confidenceLevel?: number;
    pValue?: number;
    bayesianProbability?: Record<string, number>;
    expectedLoss?: Record<string, number>;
    liftIntervals?: Record<string, [number, number]>;
    sampleSizes?: Record<string, number>;
    metricValues?: Record<string, Record<string, number>>;
    segmentResults?: Record<string, any>;
    concludedAt?: Date;
    conclusion?: string;
    recommendation?: 'IMPLEMENT_WINNER' | 'KEEP_CONTROL' | 'RUN_LONGER' | 'ITERATE';
  };

  @Column({ type: 'timestamp', nullable: true })
  startDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  endDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  pausedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  pausedBy: string;

  @Column({ type: 'text', nullable: true })
  pauseReason: string;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ABTestVariant, (variant) => variant.abTest)
  variantDetails: ABTestVariant[];

  @OneToMany(() => ABTestAssignment, (assignment) => assignment.abTest)
  assignments: ABTestAssignment[];

  @OneToMany(() => ABTestMetric, (metric) => metric.abTest)
  metrics: ABTestMetric[];
}

