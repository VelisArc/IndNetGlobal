import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum OracleType {
  PRICE_FEED = 'price_feed',
  WEATHER = 'weather',
  SHIPPING_RATES = 'shipping_rates',
  COMMODITY_PRICES = 'commodity_prices',
  EXCHANGE_RATES = 'exchange_rates',
  CUSTOMS_TARIFFS = 'customs_tariffs',
  REGULATORY_UPDATES = 'regulatory_updates',
  SUPPLIER_CREDIT = 'supplier_credit',
  MARKET_INDICES = 'market_indices',
  ESG_SCORES = 'esg_scores',
  CARBON_CREDITS = 'carbon_credits',
  GEOPOLITICAL_RISK = 'geopolitical_risk',
  CUSTOM = 'custom',
}

export enum OracleStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ERROR = 'error',
  MAINTENANCE = 'maintenance',
}

export enum DataSourceType {
  API = 'api',
  BLOCKCHAIN = 'blockchain',
  OFF_CHAIN = 'off_chain',
  HYBRID = 'hybrid',
  VRF = 'vrf',
  CUSTOM = 'custom',
}

@Entity('oracle_data_feeds')
@Index(['organizationId', 'status'])
@Index(['oracleType'])
@Index(['feedId'])
@Index(['lastUpdate'])
export class OracleDataFeed {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column({ type: 'enum', enum: OracleType })
  oracleType: OracleType;

  @Column({ type: 'enum', enum: OracleStatus, default: OracleStatus.ACTIVE })
  status: OracleStatus;

  @Column('varchar', { length: 100 })
  feedId: string;

  @Column('varchar', { length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataSourceType })
  dataSourceType: DataSourceType;

  @Column('jsonb', { nullable: true })
  dataSourceConfig: DataSourceConfig;

  @Column('jsonb', { nullable: true })
  oracleConfig: OracleConfig;

  @Column('jsonb', { nullable: true })
  aggregationConfig: AggregationConfig;

  @Column('jsonb', { nullable: true })
  currentValue: OracleValue;

  @Column('jsonb', { nullable: true })
  previousValue: OracleValue;

  @Column('timestamp', { nullable: true })
  lastUpdate: Date;

  @Column('timestamp', { nullable: true })
  nextUpdate: Date;

  @Column('int', { default: 0 })
  updateFrequencySeconds: number;

  @Column('int', { default: 0 })
  deviationThresholdBps: number;

  @Column('int', { default: 0 })
  heartbeatSeconds: number;

  @Column('int', { default: 0 })
  minAnswers: number;

  @Column('int', { default: 0 })
  maxAnswers: number;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  paymentAmount: string;

  @Column({ type: 'varchar', length: 10, default: 'LINK' })
  paymentToken: string;

  @Column('jsonb', { nullable: true })
  authorizedSigners: string[];

  @Column('jsonb', { nullable: true })
  accessControl: AccessControlConfig;

  @Column('int', { default: 0 })
  totalRequests: number;

  @Column('int', { default: 0 })
  successfulUpdates: number;

  @Column('int', { default: 0 })
  failedUpdates: number;

  @Column('decimal', { precision: 10, scale: 4, default: 0 })
  uptimePercentage: string;

  @Column('timestamp', { nullable: true })
  lastErrorAt: Date;

  @Column('text', { nullable: true })
  lastError: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface DataSourceConfig {
  apiEndpoint?: string;
  apiKey?: string;
  headers?: Record<string, string>;
  queryParams?: Record<string, string>;
  blockchainNetworkId?: string;
  contractAddress?: string;
  abi?: string;
  functionName?: string;
  webhookUrl?: string;
  webhookSecret?: string;
  customCode?: string;
}

export interface OracleConfig {
  oracleAddress?: string;
  oracleNetwork?: string;
  jobId?: string;
  requestParameters?: Record<string, any>;
  callbackFunction?: string;
  callbackGasLimit?: number;
  minConfirmations?: number;
}

export interface AggregationConfig {
  method: 'median' | 'mean' | 'mode' | 'weighted_average' | 'trimmed_mean' | 'custom';
  outlierRemoval?: OutlierRemovalConfig;
  weighting?: WeightingConfig;
  customAggregationCode?: string;
}

export interface OutlierRemovalConfig {
  enabled: boolean;
  method: 'z_score' | 'iqr' | 'percentile' | 'mad';
  threshold: number;
  windowSize: number;
}

export interface WeightingConfig {
  enabled: boolean;
  weights: Record<string, number>;
  normalize: boolean;
}

export interface OracleValue {
  value: any;
  formattedValue?: string;
  unit?: string;
  decimals?: number;
  timestamp: Date;
  blockNumber?: number;
  txHash?: string;
  confidence?: number;
  sources?: OracleSourceValue[];
  metadata?: Record<string, any>;
}

export interface OracleSourceValue {
  sourceId: string;
  sourceName: string;
  value: any;
  timestamp: Date;
  weight?: number;
  verified: boolean;
}

export interface AccessControlConfig {
  publicAccess: boolean;
  allowedAddresses: string[];
  allowedRoles: string[];
  rateLimit: RateLimitConfig;
  requirePayment: boolean;
  paymentConfig?: PaymentConfig;
}

export interface RateLimitConfig {
  requestsPerWindow: number;
  windowSeconds: number;
  burstAllowance: number;
}

export interface PaymentConfig {
  amount: string;
  token: string;
  recipient: string;
  billingModel: 'per_request' | 'subscription' | 'freemium';
  subscriptionTier?: string;
}
