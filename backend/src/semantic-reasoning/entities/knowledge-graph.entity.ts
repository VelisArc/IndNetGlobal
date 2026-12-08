import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum KnowledgeGraphStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEGRADED = 'degraded',
  MAINTENANCE = 'maintenance',
}

@Entity('knowledge_graphs')
@Index(['organization_id'])
@Index(['status', 'graph_type'])
export class KnowledgeGraph {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'enum', enum: KnowledgeGraphStatus })
  status: KnowledgeGraphStatus;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  graph_type: {
    type: 'property_graph' | 'rdf_graph' | ' hypergraph' | 'mixed';
    node_schema?: any;
    edge_schema?: any;
  };

  @Column({ type: 'jsonb' })
  nodes: Array<{
    id: string;
    label: string | string[];
    properties: Record<string, any>;
    aliases: string[];
    confidence: number;
    source: string;
    created_at: Date;
    updated_at: Date;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'jsonb' })
  edges: Array<{
    id: string;
    source: string;
    target: string;
    type: string;
    label: string;
    weight?: number;
    properties: Record<string, any>;
    directed: boolean;
    confidence: number;
    provenance_source?: string;
    created_at: Date;
    updated_at: Date;
    metadata: Record<string, any>;
  }>;

  @Column({ type: 'jsonb' })
  queries: Array<{
    id: string;
    name: string;
    query_type: 'cypher' | 'sparql' | 'graphql' | 'gql';
    query_text: string;
    parameters?: Record<string, any>;
    result_cache_key?: string;
    created_at: Date;
    last_executed: Date;
    execution_count: number;
    avg_execution_time_ms: number;
    result_count: number;
  }>;

  @Column({ type: 'jsonb' })
  algorithms: Array<{
    id: string;
    name: string;
    algorithm_type: 'shortest_path' | 'pagerank' | 'centrality' | 'community_detection' | 'clustering' | 'classification' | 'regression';
    parameters: Record<string, any>;
    last_run: Date;
    last_result: any;
    status: 'success' | 'failed' | 'running';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  embeddings: {
    enabled: boolean;
    model_name: string;
    dimensions: number;
    algorithm: 'node2vec' | 'deepwalk' | 'line' | 'graphsage' | 'gcn';
    node_vectors?: Array<{ node_id: string; vector: number[] }>;
    community_embeddings?: Array<{ community_id: string; vector: number[] }>;
  };

  @Column({ type: 'jsonb' })
  visualization: {
    layout: 'force_directed' | 'hierarchical' | 'circular' | 'fruchterman_reingold' | 'dag';
    node_size_by?: 'degree' | 'pagerank' | 'betweenness' | 'custom';
    edge_width_by?: 'weight' | 'confidence' | 'custom';
    color_by?: 'community' | 'type' | 'properties';
    interactive: boolean;
  };

  @Column({ type: 'jsonb' })
  access_control: {
    read_groups: string[];
    write_groups: string[];
    export_permissions: string[];
    audit_logging_enabled: boolean;
  };

  @Column({ type: 'jsonb' })
  clustering: {
    enabled: boolean;
    algorithm: 'louvain' | 'infomap' | 'label_propagation' | 'spectral';
    resolution_parameter: number;
    max_iterations: number;
    community_count?: number;
  };

  @Column({ type: 'jsonb' })
  analytics: {
    node_count: number;
    edge_count: number;
    density: number;
    avg_clustering_coefficient: number;
    centrality_distribution: Record<string, number>;
    community_structure: Array<{
      community_id: string;
      size: number;
      internal_edges: number;
      modularity: number;
    }>;
  };

  @Column({ default: 0 })
  version: number;

  @Column({ type: 'timestamp', nullable: true })
  last_update: Date;

  @Column({ type: 'timestamp', nullable: true })
  last_query: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}