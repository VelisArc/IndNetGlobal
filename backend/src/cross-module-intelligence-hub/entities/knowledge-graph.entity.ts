import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';

export enum GraphEntityType {
  CONCEPT = 'concept',
  ENTITY = 'entity',
  EVENT = 'event',
  PROCESS = 'process',
  METRIC = 'metric',
  DOCUMENT = 'document',
  USER = 'user',
  ORGANIZATION = 'organization',
  PRODUCT = 'product',
  CUSTOMER = 'customer',
  SUPPLIER = 'supplier',
  LOCATION = 'location',
  ASSET = 'asset',
  CONTRACT = 'contract',
  POLICY = 'policy',
  REGULATION = 'regulation',
  RISK = 'risk',
  CONTROL = 'control',
  CUSTOM = 'custom',
}

export enum GraphRelationshipType {
  RELATED_TO = 'related_to',
  CAUSES = 'causes',
  CORRELATES_WITH = 'correlates_with',
  PART_OF = 'part_of',
  CONTAINS = 'contains',
  DEPENDS_ON = 'depends_on',
  TRIGGERS = 'triggers',
  PRECEDES = 'precedes',
  FOLLOWS = 'follows',
  SIMILAR_TO = 'similar_to',
  DERIVED_FROM = 'derived_from',
  OWNS = 'owns',
  MANAGES = 'manages',
  SUPPLIES = 'supplies',
  PURCHASES = 'purchases',
  LOCATED_AT = 'located_at',
  COMPLIES_WITH = 'complies_with',
  VIOLATES = 'violates',
  MITIGATES = 'mitigates',
  MONITORS = 'monitors',
  CUSTOM = 'custom',
}

export enum GraphStatus {
  ACTIVE = 'active',
  BUILDING = 'building',
  UPDATING = 'updating',
  DEGRADED = 'degraded',
  ARCHIVED = 'archived',
}

@Entity('knowledge_graphs')
@Index(['name', 'organizationId'], { unique: true })
@Index(['status'])
export class KnowledgeGraph {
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
    enum: GraphStatus,
    default: GraphStatus.ACTIVE,
  })
  status: GraphStatus;

  @Column({ type: 'jsonb' })
  schema: {
    entityTypes: Array<{
      type: GraphEntityType;
      label: string;
      properties: Array<{
        name: string;
        type: 'STRING' | 'INTEGER' | 'FLOAT' | 'BOOLEAN' | 'DATE' | 'DATETIME' | 'JSON' | 'ARRAY' | 'GEOPOINT';
        required: boolean;
        index: boolean;
        unique: boolean;
        description?: string;
      }>;
      indexes: Array<{
        properties: string[];
        type: 'BTREE' | 'HASH' | 'FULLTEXT' | 'SPATIAL';
      }>;
    }>;
    relationshipTypes: Array<{
      type: GraphRelationshipType;
      label: string;
      fromTypes: GraphEntityType[];
      toTypes: GraphEntityType[];
      properties: Array<{
        name: string;
        type: 'STRING' | 'INTEGER' | 'FLOAT' | 'BOOLEAN' | 'DATE' | 'DATETIME' | 'JSON';
        required: boolean;
        description?: string;
      }>;
      cardinality: 'ONE_TO_ONE' | 'ONE_TO_MANY' | 'MANY_TO_ONE' | 'MANY_TO_MANY';
    }>;
    constraints: Array<{
      type: 'UNIQUE' | 'EXISTS' | 'CHECK' | 'FOREIGN_KEY';
      definition: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  storage: {
    backend: 'NEO4J' | 'JANUSGRAPH' | 'TIGERGRAPH' | 'ARANGODB' | 'ORIENTDB' | 'DGRAPH' | 'CUSTOM' | 'POSTGRESQL' | 'AGE';
    connectionConfig: Record<string, any>;
    connectionPool: {
      minConnections: number;
      maxConnections: number;
    };
    readReplicas?: Array<{
      region: string;
      endpoint: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  ingestion: {
    sources: Array<{
      id: string;
      name: string;
      type: 'MODULE' | 'EVENT_STREAM' | 'DATABASE' | 'API' | 'FILE' | 'STREAM';
      module?: string;
      config: Record<string, any>;
      mapping: {
        entityMappings: Array<{
          sourceEntity: string;
          targetEntityType: GraphEntityType;
          idField: string;
          propertyMappings: Record<string, string>;
          transformations?: Array<{
            field: string;
            type: 'RENAME' | 'CAST' | 'FORMAT' | 'EXTRACT' | 'LOOKUP' | 'CUSTOM';
            config: Record<string, any>;
          }>;
        }>;
        relationshipMappings: Array<{
          sourceEntity: string;
          targetEntity: string;
          relationshipType: GraphRelationshipType;
          fromIdField: string;
          toIdField: string;
          propertyMappings?: Record<string, string>;
        }>;
      };
      schedule: {
        cronExpression?: string;
        intervalMs?: number;
        timezone: string;
      };
      errorHandling: {
        maxRetries: number;
        deadLetterQueue: boolean;
      };
    }>;
    deduplication: {
      enabled: boolean;
      strategy: 'MERGE' | 'IGNORE' | 'UPDATE' | 'CUSTOM';
      keyFields: string[];
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  analytics: {
    algorithms: Array<{
      name: string;
      type: 'PAGERANK' | 'COMMUNITY_DETECTION' | 'CENTRALITY' | 'SHORTEST_PATH' | 'SIMILARITY' | 'LINK_PREDICTION' | 'NODE_EMBEDDING' | 'GRAPH_EMBEDDING' | 'CLUSTERING' | 'ANOMALY_DETECTION' | 'CUSTOM';
      config: Record<string, any>;
      schedule: {
        cronExpression?: string;
        intervalMs?: number;
      };
      outputProperty: string;
    }>;
    materializedViews: Array<{
      name: string;
      query: string;
      refreshInterval: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  search: {
    enabled: boolean;
    indexConfig: {
      fullTextFields: string[];
      vectorFields: Array<{
        field: string;
        dimensions: number;
        metric: 'COSINE' | 'EUCLIDEAN' | 'DOT_PRODUCT';
      }>;
      filterFields: string[];
    };
    autocomplete: {
      enabled: boolean;
      fields: string[];
      minChars: number;
      maxSuggestions: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  currentStats: {
    nodeCount: number;
    relationshipCount: number;
    entityTypeDistribution: Record<string, number>;
    relationshipTypeDistribution: Record<string, number>;
    avgDegree: number;
    density: number;
    connectedComponents: number;
    lastIngestionAt: Date;
    lastAnalyticsAt: Date;
    storageSizeGb: number;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('graph_entities')
@Index(['graphId', 'entityType'])
@Index(['graphId', 'entityId'], { unique: true })
@Index(['graphId', 'externalId', 'entityType'])
export class GraphEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  graphId: string;

  @ManyToOne(() => KnowledgeGraph, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'graph_id' })
  graph: KnowledgeGraph;

  @Column({
    type: 'enum',
    enum: GraphEntityType,
  })
  entityType: GraphEntityType;

  @Column({ length: 255 })
  entityId: string;

  @Column({ length: 255, nullable: true })
  externalId: string;

  @Column({ length: 255, nullable: true })
  externalSource: string;

  @Column({ type: 'jsonb' })
  properties: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  embeddings: Record<string, number[]>;

  @Column({ type: 'jsonb', nullable: true })
  computedProperties: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  degree: number;

  @Column({ type: 'int', default: 0 })
  inDegree: number;

  @Column({ type: 'int', default: 0 })
  outDegree: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
  pagerank: number;

  @Column({ type: 'jsonb', nullable: true })
  communityIds: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('graph_relationships')
@Index(['graphId', 'relationshipType'])
@Index(['graphId', 'fromEntityId', 'toEntityId'], { unique: true })
@Index(['graphId', 'fromEntityId'])
@Index(['graphId', 'toEntityId'])
export class GraphRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  graphId: string;

  @ManyToOne(() => KnowledgeGraph, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'graph_id' })
  graph: KnowledgeGraph;

  @Column({
    type: 'enum',
    enum: GraphRelationshipType,
  })
  relationshipType: GraphRelationshipType;

  @Column({ type: 'uuid' })
  fromEntityId: string;

  @ManyToOne(() => GraphEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'from_entity_id' })
  fromEntity: GraphEntity;

  @Column({ type: 'uuid' })
  toEntityId: string;

  @ManyToOne(() => GraphEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_entity_id' })
  toEntity: GraphEntity;

  @Column({ type: 'jsonb', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 1.0 })
  weight: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, nullable: true })
  confidence: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}