import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AttributionType {
  MARKETING = 'marketing',
  SALES = 'sales',
  PROCUREMENT = 'procurement',
  SUPPLIER = 'supplier',
  CHANNEL = 'channel',
  CAMPAIGN = 'campaign',
  CONTENT = 'content',
  TOUCHPOINT = 'touchpoint',
  CUSTOM = 'custom',
}

export enum AttributionModel {
  FIRST_TOUCH = 'first_touch',
  LAST_TOUCH = 'last_touch',
  LINEAR = 'linear',
  TIME_DECAY = 'time_decay',
  POSITION_BASED = 'position_based',
  U_SHAPED = 'u_shaped',
  W_SHAPED = 'w_shaped',
  DATA_DRIVEN = 'data_driven',
  MARKOV_CHAIN = 'markov_chain',
  SHAPLEY = 'shapley',
  CUSTOM = 'custom',
}

export enum AttributionStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  COMPUTING = 'computing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export interface AttributionRequest {
  organization_id: string;
  created_by: string;
  name: string;
  description?: string;
  type: AttributionType;
  model: AttributionModel;
  entity_type: string;
  entity_id: string;
  start_date: string;
  end_date: string;
  touchpoints: Touchpoint[];
  lookback_window?: number;
  conversion_window?: number;
  custom_weights?: Record<string, number>;
  model_config?: Record<string, any>;
}

export interface Touchpoint {
  id: string;
  channel: string;
  touchpoint_type: 'impression' | 'click' | 'view' | 'engagement' | 'conversion' | 'custom';
  type?: string;
  timestamp: string;
  value?: number;
  properties?: Record<string, any>;
  channel_group?: string;
  campaign_id?: string;
  campaign_name?: string;
  campaign_cost?: number;
  creative_id?: string;
  placement_id?: string;
}

@Entity('attributions')
@Index(['organizationId', 'status'])
@Index(['type', 'status'])
@Index(['model', 'status'])
@Index(['entityType', 'entityId'])
@Index(['createdBy'])
export class Attribution {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: Object.values(AttributionType), enumName: 'attributions_type_enum' })
  type: AttributionType;

  @Column({ type: 'enum', enum: Object.values(AttributionModel), enumName: 'attributions_model_enum' })
  model: AttributionModel;

  @Column({ name: 'entity_type', type: 'varchar', length: 100 })
  entityType: string;

  @Column({ name: 'entity_id', type: 'varchar', length: 100 })
  entityId: string;

  @Column({ type: 'enum', enum: Object.values(AttributionStatus), enumName: 'attributions_status_enum', default: AttributionStatus.DRAFT })
  status: AttributionStatus;

  @Column({ name: 'start_date', type: 'timestamp' })
  startDate: Date;

  @Column({ name: 'end_date', type: 'timestamp' })
  endDate: Date;

  @Column('jsonb')
  touchpoints: Touchpoint[];

  @Column({ name: 'lookback_window', type: 'int', nullable: true })
  lookbackWindow: number;

  @Column({ name: 'conversion_window', type: 'int', nullable: true })
  conversionWindow: number;

  @Column({ name: 'custom_weights', type: 'jsonb', nullable: true })
  customWeights: Record<string, number>;

  @Column({ name: 'model_config', type: 'jsonb', nullable: true })
  modelConfig: Record<string, any>;

  @Column('jsonb', { nullable: true })
  results: AttributionValueResult[];

  @Column({ name: 'channel_summary', type: 'jsonb', nullable: true })
  channelSummary: ChannelSummary[];

  @Column({ name: 'campaign_summary', type: 'jsonb', nullable: true })
  campaignSummary: CampaignSummary[];

  @Column({ name: 'model_comparison', type: 'jsonb', nullable: true })
  modelComparison: Record<string, { overall_attribution: number; channel_weights: Record<string, number> }>;

  @Column({ name: 'path_analysis', type: 'jsonb', nullable: true })
  pathAnalysis: AttributionPathAnalysis;

  @Column({ name: 'computed_at', type: 'timestamp', nullable: true })
  computedAt: Date;

  @Column({ name: 'computation_time_ms', type: 'int', nullable: true })
  computationTimeMs: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column('jsonb', { nullable: true })
  channelPerformance: ChannelPerformance[];

  @Column('jsonb', { nullable: true })
  journeyAnalysis: JourneyAnalysis;

  @Column('jsonb', { nullable: true })
  incrementality: IncrementalityResult;

  @Column('jsonb', { nullable: true })
  counterfactuals: CounterfactualResult[];

  @Column('jsonb', { nullable: true })
  sensitivityAnalysis: SensitivityAnalysis;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export interface AttributionValueResult {
  touchpoint_id: string;
  weight: number;
  attributed_value: number;
  confidence: number;
}

export interface AttributionResult {
  attribution: Attribution;
  insights: string[];
  recommendations: string[];
}

export interface ChannelSummary {
  channel: string;
  touchpoint_count: number;
  total_weight: number;
  total_attributed_value: number;
  avg_weight: number;
}

export interface CampaignSummary {
  campaign_id: string;
  campaign_name: string;
  touchpoint_count: number;
  total_weight: number;
  total_attributed_value: number;
  roi: number;
}

export interface AttributionPathAnalysis {
  avg_path_length: number;
  most_common_paths: Array<{ path: string[]; frequency: number; conversion_rate: number }>;
  dropout_points: Array<{ step: number; touchpoint_type: string; dropout_rate: number }>;
}

export interface ChannelPerformance {
  channel: string;
  total_touchpoints: number;
  attributed_conversions: number;
  attributed_revenue: number;
  average_weight: number;
  roi: number;
  cpa: number;
  roas: number;
}

export interface JourneyAnalysis {
  avg_journey_length: number;
  avg_time_to_conversion: number;
  most_common_paths: PathAnalysis[];
  drop_off_points: DropOffPoint[];
  assisted_conversions: AssistedConversion[];
}

export interface PathAnalysis {
  path: string[];
  count: number;
  conversion_rate: number;
  avg_time: number;
  revenue: number;
}

export interface DropOffPoint {
  step: number;
  channel: string;
  drop_off_rate: number;
  users_dropped: number;
}

export interface AssistedConversion {
  channel: string;
  assisted_conversions: number;
  last_click_conversions: number;
  assist_ratio: number;
}

export interface IncrementalityResult {
  incremental_conversions: number;
  incremental_revenue: number;
  lift_percentage: number;
  confidence_interval: [number, number];
  p_value: number;
  test_method: 'geo' | 'user' | 'time' | 'intent_to_treat' | 'per_protocol';
  test_group_size: number;
  control_group_size: number;
}

export interface CounterfactualResult {
  scenario: string;
  predicted_conversions: number;
  predicted_revenue: number;
  difference: number;
  confidence: number;
}

export interface SensitivityAnalysis {
  parameter: string;
  range: [number, number];
  impact_on_attribution: number;
  elasticity: number;
}
