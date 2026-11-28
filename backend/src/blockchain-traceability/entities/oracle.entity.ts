import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum OracleType {
  PRICE_FEED = 'price_feed',
  WEATHER = 'weather',
  IOT_SENSOR = 'iot_sensor',
  CUSTOMS = 'customs',
  LOGISTICS = 'logistics',
  CERTIFICATION = 'certification',
  KYC_AML = 'kyc_aml',
  RANDOMNESS = 'randomness',
  CROSS_CHAIN = 'cross_chain',
  CUSTOM = 'custom',
}

export enum OracleStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ERROR = 'error',
}

@Entity('blockchain_oracles')
@Index(['name'], { unique: true })
@Index(['type', 'status'])
@Index(['contract_address', 'network'])
@Index(['organization_id', 'type', 'status'])
export class OracleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @Column({ length: 100, unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: OracleType,
  })
  type: OracleType;

  @Column({ length: 100 })
  network: string;

  @Column({ length: 66, nullable: true })
  contract_address: string; // Oracle contract address

  @Column({ length: 66, nullable: true })
  aggregator_address: string; // For Chainlink-style aggregators

  @Column({ type: 'jsonb', nullable: true })
  data_feeds: Array<{
    feed_id: string;
    name: string;
    description: string;
    update_frequency_seconds: number;
    deviation_threshold_bps: number; // Basis points
    heartbeat_seconds: number;
    min_answers: number;
    max_answers: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    provider: string; // 'chainlink', 'band', 'api3', 'custom', 'internal'
    api_endpoint?: string;
    api_key_ref?: string; // Reference to secret manager
    authentication?: {
      type: 'api_key' | 'bearer' | 'basic' | 'signature';
      config: Record<string, any>;
    };
    request_parameters?: Record<string, any>;
    response_path?: string; // JSONPath to extract value
    transformation?: {
      type: 'multiply' | 'divide' | 'add' | 'subtract' | 'custom';
      value?: number;
      custom_function?: string;
    };
  };

  @Column({
    type: 'enum',
    enum: OracleStatus,
    default: OracleStatus.ACTIVE,
  })
  status: OracleStatus;

  @Column({ type: 'jsonb', nullable: true })
  last_update: {
    value: any;
    timestamp: Date;
    block_number?: number;
    tx_hash?: string;
    round_id?: number;
    answered_by?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  performance_metrics: {
    total_updates: number;
    successful_updates: number;
    failed_updates: number;
    avg_response_time_ms: number;
    last_error?: string;
    last_error_at?: Date;
    uptime_percentage: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    alert_thresholds: {
      staleness_seconds?: number;
      deviation_bps?: number;
      error_rate_percent?: number;
    };
    alert_channels: string[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
