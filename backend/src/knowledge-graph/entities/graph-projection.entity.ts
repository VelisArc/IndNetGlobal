import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export enum ProjectionType {
  NODE = 'node',
  EDGE = 'edge',
  SUBGRAPH = 'subgraph',
  AGGREGATE = 'aggregate',
  TEMPORAL = 'temporal',
  HIERARCHICAL = 'hierarchical',
  BIPARTITE = 'bipartite',
}

export enum ProjectionStatus {
  BUILDING = 'building',
  READY = 'ready',
  STALE = 'stale',
  ERROR = 'error',
  DELETED = 'deleted',
}

export enum RefreshStrategy {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT_DRIVEN = 'event_driven',
  CONTINUOUS = 'continuous',
}

@Entity('graph_projections')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'projectionType'])
export class GraphProjection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  projectionType: ProjectionType;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  nodeFilters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  edgeFilters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  nodeProperties: string[];

  @Column({ type: 'simple-json', nullable: true })
  edgeProperties: string[];

  @Column({ type: 'simple-json', nullable: true })
  aggregationConfig: AggregationConfig;

  @Column({ type: 'simple-json', nullable: true })
  temporalConfig: TemporalConfig;

  @Column({ type: 'simple-json', nullable: true })
  hierarchicalConfig: HierarchicalConfig;

  @Column({ type: 'varchar', length: 20, default: 'building' })
  status: ProjectionStatus;

  /**
   * Marks the projection that analytics and traversal use when the caller
   * does not name one explicitly.
   */
  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  refreshStrategy: RefreshStrategy;

  @Column({ type: 'varchar', length: 100, nullable: true })
  cronExpression: string;

  @Column({ type: 'simple-json', nullable: true })
  eventTriggers: string[];

  @Column({ type: 'bigint', default: 0 })
  nodeCount: number;

  @Column({ type: 'bigint', default: 0 })
  edgeCount: number;

  @Column({ type: 'bigint', default: 0 })
  sizeBytes: number;

  @Column({ type: 'float', nullable: true })
  buildTimeMs: number;

  @Column({ type: Date, nullable: true })
  lastBuiltAt: Date;

  @Column({ type: Date, nullable: true })
  lastRefreshedAt: Date;

  @Column({ type: Date, nullable: true })
  nextRefreshAt: Date;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'int', default: 0 })
  refreshCount: number;

  @Column({ type: 'int', default: 0 })
  failedRefreshCount: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;
}

export interface AggregationConfig {
  groupBy: string[];
  aggregations: Aggregation[];
  having?: Record<string, any>;
  limit?: number;
}

export interface Aggregation {
  name: string;
  property: string;
  function: 'count' | 'sum' | 'avg' | 'min' | 'max' | 'stddev' | 'percentile' | 'collect' | 'count_distinct';
  alias?: string;
  percentile?: number;
}

export interface TemporalConfig {
  timeProperty: string;
  granularity: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
  windowSize?: number;
  windowUnit?: 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks' | 'months';
  overlap?: number;
  includeCurrent?: boolean;
}

export interface HierarchicalConfig {
  rootEntityTypes: string[];
  parentRelationshipTypes: string[];
  childRelationshipTypes: string[];
  maxDepth?: number;
  includeRoot?: boolean;
  pathProperty?: string;
  levelProperty?: string;
}