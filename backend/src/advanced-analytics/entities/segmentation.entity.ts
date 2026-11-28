import {
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SegmentationType {
  CUSTOMER = 'customer',
  SUPPLIER = 'supplier',
  PRODUCT = 'product',
  TRANSACTION = 'transaction',
  SPEND = 'spend',
  RISK = 'risk',
  BEHAVIORAL = 'behavioral',
  DEMOGRAPHIC = 'demographic',
  GEOGRAPHIC = 'geographic',
  VALUE_BASED = 'value_based',
  CUSTOM = 'custom',
}

export enum SegmentationMethod {
  KMEANS = 'kmeans',
  DBSCAN = 'dbscan',
  HIERARCHICAL = 'hierarchical',
  GMM = 'gmm',
  SPECTRAL = 'spectral',
  RFM = 'rfm',
  DECISION_TREE = 'decision_tree',
  RULE_BASED = 'rule_based',
  NEURAL_NETWORK = 'neural_network',
  AUTOENCODER = 'autoencoder',
  CUSTOM = 'custom',
}

export enum SegmentStatus {
  DRAFT = 'draft',
  TRAINING = 'training',
  READY = 'ready',
  COMPUTED = 'computed',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  FAILED = 'failed',
}

export interface SegmentationRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: SegmentationType;
  method: SegmentationMethod;
  features: FeatureDefinition[];
  n_segments?: number;
  method_config?: Record<string, any>;
  filters?: Record<string, any>;
  rules?: Record<string, any>[];
  tags?: string[];
  observations?: Array<{
    id: string;
    entity_type?: string;
    values: Record<string, any>;
  }>;
}

export interface FeatureDefinition {
  name: string;
  type: 'numeric' | 'categorical' | 'datetime' | 'boolean' | 'text';
  source: string;
  transformation?: string;
  importance?: number;
  nullable: boolean;
  weight?: number;
  preprocessing?: PreprocessingConfig;
}

export interface PreprocessingConfig {
  imputation?: 'mean' | 'median' | 'mode' | 'constant' | 'knn' | 'iterative';
  scaling?: 'standard' | 'minmax' | 'robust' | 'maxabs' | 'quantile' | 'power';
  encoding?: 'onehot' | 'label' | 'target' | 'binary' | 'ordinal' | 'hashing';
  dimensionality_reduction?: 'pca' | 'tsne' | 'umap' | 'ica' | 'lda' | 'autoencoder';
}

@Entity('segmentations')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['method', 'status'])
@Index(['createdBy'])
export class Segmentation {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SegmentationType })
  type: SegmentationType;

  @Column({ type: 'enum', enum: SegmentationMethod })
  method: SegmentationMethod;

  @Column({ type: 'enum', enum: SegmentStatus, default: 'draft' })
  status: string;

  @Column('jsonb')
  features: FeatureDefinition[];

  @Column('int', { nullable: true })
  n_segments: number;

  @Column('jsonb', { nullable: true })
  method_config: Record<string, any>;

  @Column('jsonb', { nullable: true })
  filters: Record<string, any>;

  @Column('jsonb', { nullable: true })
  segments: SegmentCluster[];

  @Column('jsonb', { nullable: true })
  segment_profiles: SegmentProfile[];

  @Column('jsonb', { nullable: true })
  transition_matrix: TransitionMatrix;

  @Column('jsonb', { nullable: true })
  stability_metrics: StabilityMetrics;

  @Column('jsonb', { nullable: true })
  quality_metrics: QualityMetrics;

  @Column('jsonb', { nullable: true })
  feature_importance: FeatureImportance[];

  @Column('jsonb', { nullable: true })
  cluster_centers: ClusterCenter[];

  @Column('jsonb', { nullable: true })
  silhouettes: SilhouetteScore[];

  @Column('jsonb', { nullable: true })
  drift_monitoring: DriftMonitoringConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('timestamp', { nullable: true })
  trained_at: Date;

  @Column('timestamp', { nullable: true })
  last_assigned_at: Date;

  @Column('uuid', { nullable: true })
  model_version_id: string;

  @Column('uuid', { nullable: true })
  pipeline_run_id: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface SegmentCluster {
  id?: string;
  segment_id?: string;
  name: string;
  description: string;
  size: number;
  percentage: number;
  center?: number[];
  centroid?: number[];
  boundary?: BoundaryInfo;
  characteristics: Record<string, any>;
  key_differentiators?: string[];
  profile?: Record<string, { segment_mean: number; overall_mean: number; index: number }>;
}

/** Persisted segmentation job and its computed clusters. */
@Entity('analytics_segments')
@Index(['organization_id', 'status'])
@Index(['type', 'status'])
@Index(['method', 'status'])
export class Segment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @Column('uuid')
  created_by: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('varchar', { length: 40 })
  type: SegmentationType;

  @Column('varchar', { length: 40 })
  method: SegmentationMethod;

  @Column('varchar', { length: 20, default: SegmentStatus.DRAFT })
  status: SegmentStatus;

  @Column('jsonb')
  features: FeatureDefinition[];

  @Column('jsonb', { nullable: true })
  method_config: Record<string, any>;

  @Column('jsonb', { nullable: true })
  rules: Record<string, any>[];

  @Column('jsonb', { nullable: true })
  segments: SegmentCluster[];

  @Column('jsonb', { nullable: true })
  evaluation: { silhouette_score?: number; davies_bouldin_index?: number; [key: string]: number | undefined };

  @Column('jsonb', { nullable: true })
  feature_importance: { feature: string; importance: number }[];

  @Column('timestamp', { nullable: true })
  computed_at: Date;

  @Column('int', { nullable: true })
  computation_time_ms: number;

  @Column('int', { default: 0 })
  total_entities: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

export interface SegmentationResult {
  segment: Segment;
  assignments: Array<{ entity_id: string; segment_id: string; confidence?: number }>;
  insights: string[];
}

export interface BoundaryInfo {
  type: 'convex_hull' | 'bounding_box' | 'ellipsoid' | 'custom';
  coordinates: number[][];
  volume: number;
}

export interface SegmentProfile {
  segment_id: string;
  size: number;
  percentage: number;
  key_characteristics: Record<string, unknown>;
  metrics: Record<string, unknown>;
  recommendations: string[];
}

export interface DemographicProfile {
  age_distribution: AgeDistribution;
  gender_distribution: GenderDistribution;
  location_distribution: LocationDistribution;
  income_distribution: IncomeDistribution;
}

export interface AgeDistribution {
  buckets: { range: string; percentage: number }[];
  mean: number;
  median: number;
  std: number;
}

export interface GenderDistribution {
  male: number;
  female: number;
  other: number;
  unknown: number;
}

export interface LocationDistribution {
  countries: { country: string; percentage: number }[];
  regions: { region: string; percentage: number }[];
  cities: { city: string; percentage: number }[];
}

export interface IncomeDistribution {
  brackets: { range: string; percentage: number }[];
  mean: number;
  median: number;
}

export interface BehavioralProfile {
  frequency: FrequencyProfile;
  recency: RecencyProfile;
  monetary: MonetaryProfile;
  channel_preferences: ChannelPreference[];
  product_affinities: ProductAffinity[];
  engagement_patterns: EngagementPattern[];
}

export interface FrequencyProfile {
  mean: number;
  median: number;
  std: number;
  distribution: { range: string; percentage: number }[];
}

export interface RecencyProfile {
  mean_days: number;
  median_days: number;
  distribution: { range: string; percentage: number }[];
}

export interface MonetaryProfile {
  mean: number;
  median: number;
  std: number;
  percentiles: { p25: number; p50: number; p75: number; p90: number; p99: number };
}

export interface ChannelPreference {
  channel: string;
  percentage: number;
  engagement_score: number;
}

export interface ProductAffinity {
  product_category: string;
  affinity_score: number;
  cross_sell_potential: number;
}

export interface EngagementPattern {
  pattern: string;
  percentage: number;
  description: string;
}

export interface ValueProfile {
  ltv: number;
  historical_revenue: number;
  predicted_revenue: number;
  profit_margin: number;
  cost_to_serve: number;
  value_tier: 'platinum' | 'gold' | 'silver' | 'bronze' | 'basic';
}

export interface RiskProfile {
  churn_probability: number;
  fraud_score: number;
  credit_risk: number;
  compliance_risk: number;
  risk_tier: 'very_low' | 'low' | 'medium' | 'high' | 'very_high';
}

export interface PreferenceProfile {
  communication_channels: CommunicationPreference[];
  content_preferences: ContentPreference[];
  timing_preferences: TimingPreference[];
  personalization_level: number;
}

export interface CommunicationPreference {
  channel: string;
  frequency: string;
  opted_in: boolean;
  engagement_rate: number;
}

export interface ContentPreference {
  category: string;
  interest_level: number;
  preferred_format: string;
}

export interface TimingPreference {
  timezone: string;
  preferred_days: string[];
  preferred_hours: number[];
}

export interface LTVProfile {
  predicted_ltv: number;
  confidence_interval: [number, number];
  time_horizon: string;
  key_drivers: string[];
}

export interface ChurnRiskProfile {
  probability: number;
  risk_factors: string[];
  protective_factors: string[];
  recommended_actions: string[];
}

export interface EngagementProfile {
  score: number;
  level: 'very_low' | 'low' | 'medium' | 'high' | 'very_high';
  trend: 'increasing' | 'decreasing' | 'stable';
  last_activity: Date;
}

export interface TransitionMatrix {
  from_segment: string;
  to_segment: string;
  probability: number;
  count: number;
  period: string;
}

export interface StabilityMetrics {
  overall_stability: number;
  segment_stability: { segment_id: string; stability: number }[];
  jaccard_index: number;
  adjusted_rand_index: number;
  normalized_mutual_info: number;
  variation_of_information: number;
}

export interface QualityMetrics {
  silhouette_score: number;
  calinski_harabasz_index: number;
  davies_bouldin_index: number;
  within_cluster_sum_squares: number;
  between_cluster_sum_squares: number;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  rank: number;
  method: 'permutation' | 'shap' | 'builtin' | 'coefficients';
}

export interface ClusterCenter {
  segment_id: string;
  coordinates: number[];
  radius: number;
  density: number;
}

export interface SilhouetteScore {
  segment_id: string;
  score: number;
  mean_score: number;
}

export interface DriftMonitoringConfig {
  enabled: boolean;
  methods: ('psi' | 'ks' | 'chi_square' | 'jensen_shannon' | 'wasserstein' | 'custom')[];
  threshold: number;
  check_frequency: string;
  alert_on_drift: boolean;
  baseline_window: string;
  detection_window: string;
}
