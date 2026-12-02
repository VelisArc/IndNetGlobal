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

export enum QueryLanguage {
  CYPHER = 'cypher',
  GREMLIN = 'gremlin',
  SPARQL = 'sparql',
  GRAPHQL = 'graphql',
  SQL = 'sql',
  DSL = 'dsl',
}

export enum QueryStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

export enum QueryType {
  READ = 'read',
  WRITE = 'write',
  SCHEMA = 'schema',
  ADMIN = 'admin',
  ANALYTICS = 'analytics',
  TRAVERSAL = 'traversal',
  PATTERN_MATCH = 'pattern_match',
  SHORTEST_PATH = 'shortest_path',
  CENTRALITY = 'centrality',
  COMMUNITY = 'community',
  SIMILARITY = 'similarity',
  RECOMMENDATION = 'recommendation',
}

@Entity('graph_queries')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'queryType'])
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'createdAt'])
export class GraphQuery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  queryLanguage: QueryLanguage;

  @Column({ type: 'varchar', length: 30 })
  queryType: QueryType;

  @Column({ type: 'text' })
  query: string;

  @Column({ type: 'simple-json', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: QueryStatus;

  @Column({ type: 'simple-json', nullable: true })
  result: QueryResult;

  @Column({ type: 'int', default: 0 })
  resultCount: number;

  @Column({ type: 'bigint', default: 0 })
  resultSizeBytes: number;

  @Column({ type: 'float', nullable: true })
  executionTimeMs: number;

  @Column({ type: 'float', nullable: true })
  planningTimeMs: number;

  @Column({ type: 'int', default: 0 })
  nodesScanned: number;

  @Column({ type: 'int', default: 0 })
  edgesTraversed: number;

  @Column({ type: 'int', default: 0 })
  cacheHits: number;

  @Column({ type: 'int', default: 0 })
  cacheMisses: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'simple-json', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'int', default: 30000 })
  timeoutMs: number;

  @Column({ type: 'int', default: 10000 })
  maxResults: number;

  @Column({ type: 'boolean', default: false })
  useCache: boolean;

  @Column({ type: 'boolean', default: false })
  explainOnly: boolean;

  @Column({ type: 'simple-json', nullable: true })
  executionPlan: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  profile: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;
}

export interface QueryResult {
  type: 'nodes' | 'edges' | 'paths' | 'table' | 'graph' | 'scalar' | 'aggregation';
  data: any[];
  columns?: string[];
  statistics?: QueryStatistics;
  visualization?: VisualizationConfig;
}

export interface QueryStatistics {
  nodesReturned: number;
  edgesReturned: number;
  pathsReturned: number;
  rowsReturned: number;
  dbHits: number;
  memoryUsedBytes: number;
  cpuTimeMs: number;
}

export interface VisualizationConfig {
  type: 'graph' | 'table' | 'tree' | 'force' | 'hierarchical' | 'circular' | 'timeline';
  nodeConfig?: NodeVisualConfig;
  edgeConfig?: EdgeVisualConfig;
  layout?: LayoutConfig;
  interactions?: InteractionConfig;
}

export interface NodeVisualConfig {
  labelProperty: string;
  colorProperty?: string;
  sizeProperty?: string;
  shapeProperty?: string;
  imageProperty?: string;
  tooltipProperties?: string[];
  clusterBy?: string;
}

export interface EdgeVisualConfig {
  labelProperty?: string;
  colorProperty?: string;
  widthProperty?: string;
  styleProperty?: string;
  arrowProperty?: string;
  tooltipProperties?: string[];
}

export interface LayoutConfig {
  algorithm: 'force' | 'hierarchical' | 'circular' | 'grid' | 'radial' | 'dagre' | 'cola';
  options?: Record<string, any>;
  animate?: boolean;
  duration?: number;
}

export interface InteractionConfig {
  zoom?: boolean;
  pan?: boolean;
  drag?: boolean;
  select?: boolean;
  hover?: boolean;
  click?: boolean;
  contextMenu?: boolean;
}