import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { FederationGatewayEntity } from './federation-gateway.entity';
import { SubgraphEntity } from './subgraph.entity';

export enum MetricType {
  REQUEST_COUNT = 'request_count',
  REQUEST_LATENCY = 'request_latency',
  ERROR_COUNT = 'error_count',
  ERROR_RATE = 'error_rate',
  CACHE_HIT_RATE = 'cache_hit_rate',
  SUBGRAPH_LATENCY = 'subgraph_latency',
  SUBGRAPH_ERROR_RATE = 'subgraph_error_rate',
  ACTIVE_CONNECTIONS = 'active_connections',
  THROUGHPUT = 'throughput',
  QUERY_COMPLEXITY = 'query_complexity',
  QUERY_DEPTH = 'query_depth',
}

export enum AggregationType {
  SUM = 'sum',
  AVG = 'avg',
  MIN = 'min',
  MAX = 'max',
  COUNT = 'count',
  P50 = 'p50',
  P90 = 'p90',
  P95 = 'p95',
  P99 = 'p99',
}

@Entity('graphql_federation_gateway_metrics')
@Index(['gatewayId', 'metricType', 'timestamp'])
@Index(['subgraphId', 'metricType', 'timestamp'])
@Index(['timestamp'])
export class GatewayMetricsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @ManyToOne(() => FederationGatewayEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gatewayId' })
  gateway: FederationGatewayEntity;

  @Column({ type: 'uuid', nullable: true })
  subgraphId: string;

  @ManyToOne(() => SubgraphEntity, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'subgraphId' })
  subgraph: SubgraphEntity;

  @Column({
    type: 'enum',
    enum: MetricType,
  })
  metricType: MetricType;

  @Column({
    type: 'enum',
    enum: AggregationType,
    default: AggregationType.AVG,
  })
  aggregation: AggregationType;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  minValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  maxValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  stdDev: number;

  @Column({ type: 'bigint', default: 1 })
  sampleCount: number;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  dimensions: Record<string, string>; // Additional dimensions like operationName, clientName, etc.

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}