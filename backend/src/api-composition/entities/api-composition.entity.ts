import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum SubgraphStatus {
  REGISTERED = 'registered',
  ACTIVE = 'active',
  DEGRADED = 'degraded',
  DOWN = 'down',
  DEPRECATED = 'deprecated',
}

export enum CompositionStatus {
  PENDING = 'pending',
  COMPOSING = 'composing',
  COMPOSED = 'composed',
  FAILED = 'failed',
  PUBLISHED = 'published',
  ROLLED_BACK = 'rolled_back',
}

export enum GatewayStatus {
  HEALTHY = 'healthy',
  DEGRADED = 'degraded',
  UNHEALTHY = 'unhealthy',
  MAINTENANCE = 'maintenance',
}

export enum SchemaChangeType {
  ADD_FIELD = 'add_field',
  REMOVE_FIELD = 'remove_field',
  MODIFY_FIELD = 'modify_field',
  ADD_TYPE = 'add_type',
  REMOVE_TYPE = 'remove_type',
  MODIFY_TYPE = 'modify_type',
  ADD_DIRECTIVE = 'add_directive',
  REMOVE_DIRECTIVE = 'remove_directive',
  BREAKING = 'breaking',
  NON_BREAKING = 'non_breaking',
}

export enum ApiMeshPolicyType {
  RATE_LIMIT = 'rate_limit',
  AUTHENTICATION = 'authentication',
  AUTHORIZATION = 'authorization',
  TRANSFORMATION = 'transformation',
  CACHING = 'caching',
  RETRY = 'retry',
  TIMEOUT = 'timeout',
  CIRCUIT_BREAKER = 'circuit_breaker',
  OBSERVABILITY = 'observability',
}

@Entity('api_subgraphs')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['routingUrl'])
export class ApiSubgraph {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 500 })
  routingUrl: string;

  @Column({ type: 'text', nullable: true })
  schema: string;

  @Column({ type: 'jsonb', nullable: true })
  schemaSDL: Record<string, any>;

  @Column({
    type: 'enum',
    enum: SubgraphStatus,
    default: SubgraphStatus.REGISTERED,
  })
  status: SubgraphStatus;

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  introspectionHeaders: Record<string, string>;

  @Column({ type: 'boolean', default: true })
  introspectionEnabled: boolean;

  @Column({ type: 'int', default: 30 })
  timeoutMs: number;

  @Column({ type: 'jsonb', nullable: true })
  healthCheck: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  lastHealthCheck: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastSchemaUpdate: Date;

  @Column({ type: 'int', default: 0 })
  schemaVersion: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ApiComposition, (composition) => composition.subgraph)
  compositions: ApiComposition[];
}

@Entity('api_compositions')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'name'])
export class ApiComposition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CompositionStatus,
    default: CompositionStatus.PENDING,
  })
  status: CompositionStatus;

  @Column({ type: 'text', nullable: true })
  composedSchema: string;

  @Column({ type: 'jsonb', nullable: true })
  composedSchemaSDL: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  subgraphConfigs: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  federationConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  warnings: Record<string, any>[];

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  previousCompositionId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  publishedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  composedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ApiSubgraph, (subgraph) => subgraph.compositions)
  @JoinColumn({ name: 'subgraph_id' })
  subgraph: ApiSubgraph;

  @OneToMany(() => CompositionSubgraph, (cs) => cs.composition)
  compositionSubgraphs: CompositionSubgraph[];
}

@Entity('composition_subgraphs')
@Index(['compositionId', 'subgraphId'], { unique: true })
export class CompositionSubgraph {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  compositionId: string;

  @ManyToOne(() => ApiComposition, (composition) => composition.compositionSubgraphs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'composition_id' })
  composition: ApiComposition;

  @Column({ type: 'uuid' })
  subgraphId: string;

  @ManyToOne(() => ApiSubgraph, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subgraph_id' })
  subgraph: ApiSubgraph;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('api_gateways')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
export class ApiGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  host: string;

  @Column({ type: 'int', default: 4000 })
  port: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  graphqlPath: string;

  @Column({
    type: 'enum',
    enum: GatewayStatus,
    default: GatewayStatus.HEALTHY,
  })
  status: GatewayStatus;

  @Column({ type: 'uuid', nullable: true })
  compositionId: string;

  @ManyToOne(() => ApiComposition, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'composition_id' })
  composition: ApiComposition;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  cors: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rateLimiting: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  authentication: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  caching: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  observability: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  customDirectives: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  plugins: Record<string, any>[];

  @Column({ type: 'timestamp', nullable: true })
  lastHealthCheck: Date;

  @Column({ type: 'jsonb', nullable: true })
  healthMetrics: Record<string, any>;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => GatewayPolicy, (policy) => policy.gateway)
  policies: GatewayPolicy[];

  @OneToMany(() => GatewayRoute, (route) => route.gateway)
  routes: GatewayRoute[];
}

@Entity('gateway_policies')
@Index(['gatewayId', 'policyType'])
@Index(['gatewayId', 'isEnabled'])
export class GatewayPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @ManyToOne(() => ApiGateway, (gateway) => gateway.policies, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gateway_id' })
  gateway: ApiGateway;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ApiMeshPolicyType,
  })
  policyType: ApiMeshPolicyType;

  @Column({ type: 'jsonb' })
  config: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  isEnabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  matchConditions: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('gateway_routes')
@Index(['gatewayId', 'path'])
@Index(['gatewayId', 'isActive'])
export class GatewayRoute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @ManyToOne(() => ApiGateway, (gateway) => gateway.routes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gateway_id' })
  gateway: ApiGateway;

  @Column({ type: 'varchar', length: 255 })
  path: string;

  @Column({ type: 'jsonb', nullable: true })
  methods: string[];

  @Column({ type: 'uuid', nullable: true })
  subgraphId: string;

  @ManyToOne(() => ApiSubgraph, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'subgraph_id' })
  subgraph: ApiSubgraph;

  @Column({ type: 'jsonb', nullable: true })
  upstreamConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  transformation: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('schema_changes')
@Index(['organizationId', 'subgraphId', 'changeType'])
@Index(['organizationId', 'detectedAt'])
export class SchemaChange {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  subgraphId: string;

  @ManyToOne(() => ApiSubgraph, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subgraph_id' })
  subgraph: ApiSubgraph;

  @Column({ type: 'uuid', nullable: true })
  compositionId: string;

  @ManyToOne(() => ApiComposition, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'composition_id' })
  composition: ApiComposition;

  @Column({
    type: 'enum',
    enum: SchemaChangeType,
  })
  changeType: SchemaChangeType;

  @Column({ type: 'varchar', length: 100 })
  typeName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  fieldName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: false })
  isBreaking: boolean;

  @Column({ type: 'jsonb', nullable: true })
  oldValue: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  newValue: Record<string, any>;

  @Column({ type: 'timestamp' })
  detectedAt: Date;

  @Column({ type: 'boolean', default: false })
  notified: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('api_mesh_analytics')
@Index(['organizationId', 'date'])
@Index(['gatewayId', 'date'])
export class ApiMeshAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  gatewayId: string;

  @ManyToOne(() => ApiGateway, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gateway_id' })
  gateway: ApiGateway;

  @Column({ type: 'int', default: 0 })
  totalRequests: number;

  @Column({ type: 'int', default: 0 })
  successfulRequests: number;

  @Column({ type: 'int', default: 0 })
  failedRequests: number;

  @Column({ type: 'int', default: 0 })
  cachedRequests: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgLatencyMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p50LatencyMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p95LatencyMs: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  p99LatencyMs: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  errorRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  cacheHitRate: number;

  @Column({ type: 'jsonb', nullable: true })
  bySubgraph: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  byOperation: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('api_documentation')
@Index(['organizationId', 'subgraphId'])
@Index(['organizationId', 'compositionId'])
export class ApiDocumentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  subgraphId: string;

  @ManyToOne(() => ApiSubgraph, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subgraph_id' })
  subgraph: ApiSubgraph;

  @Column({ type: 'uuid', nullable: true })
  compositionId: string;

  @ManyToOne(() => ApiComposition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'composition_id' })
  composition: ApiComposition;

  @Column({ type: 'jsonb' })
  content: Record<string, any>;

  @Column({ type: 'varchar', length: 50, default: '1.0.0' })
  version: string;

  @Column({ type: 'boolean', default: true })
  isPublic: boolean;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}