import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum MetricGranularity {
  MINUTE = 'minute',
  HOUR = 'hour',
  DAY = 'day',
}

@Entity('processing_metrics')
@Index(['topicId', 'granularity', 'timestamp'])
@Index(['subscriptionId', 'granularity', 'timestamp'])
@Index(['organizationId', 'granularity', 'timestamp'])
export class ProcessingMetrics {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid', { nullable: true })
  topicId: string;

  @Column('uuid', { nullable: true })
  subscriptionId: string;

  @Column({ type: 'enum', enum: MetricGranularity })
  granularity: MetricGranularity;

  @Column('timestamp')
  timestamp: Date;

  @Column('bigint', { default: 0 })
  messagesProduced: string;

  @Column('bigint', { default: 0 })
  messagesConsumed: string;

  @Column('bigint', { default: 0 })
  messagesFailed: string;

  @Column('bigint', { default: 0 })
  messagesRetried: string;

  @Column('bigint', { default: 0 })
  messagesDeadLettered: string;

  @Column('bigint', { default: 0 })
  bytesProduced: string;

  @Column('bigint', { default: 0 })
  bytesConsumed: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  produceLatencyAvg: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  produceLatencyP50: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  produceLatencyP95: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  produceLatencyP99: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  consumeLatencyAvg: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  consumeLatencyP50: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  consumeLatencyP95: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  consumeLatencyP99: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  endToEndLatencyAvg: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  endToEndLatencyP50: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  endToEndLatencyP95: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  endToEndLatencyP99: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  throughputPerSecond: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  errorRate: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  retryRate: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  deadLetterRate: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  consumerLagMax: string;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  consumerLagAvg: string;

  @Column('int', { default: 0 })
  activeConsumers: number;

  @Column('int', { default: 0 })
  rebalanceCount: number;

  @Column('jsonb', { nullable: true })
  partitionMetrics: PartitionMetric[];

  @CreateDateColumn()
  createdAt: Date;
}

export interface PartitionMetric {
  partition: number;
  messagesProduced: number;
  messagesConsumed: number;
  lag: number;
  earliestOffset: string;
  latestOffset: string;
  consumerId?: string;
}