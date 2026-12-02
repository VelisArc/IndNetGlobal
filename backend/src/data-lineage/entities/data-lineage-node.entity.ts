import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type LineageEntityType = 'table' | 'view' | 'column' | 'pipeline' | 'dataset' | 'api';

@Entity('data_lineage_nodes')
@Index('IDX_lineage_node_org_type', ['organization_id', 'entity_type'])
@Index('IDX_lineage_node_org_entity', ['organization_id', 'entity_id'])
export class DataLineageNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ type: 'varchar', length: 30 })
  entity_type: LineageEntityType;

  @Column({ length: 200 })
  entity_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export type LineageRelationshipType = 'flows_to' | 'derived_from' | 'references' | 'transforms';

@Entity('data_lineage_edges')
@Index('IDX_lineage_edge_org_source', ['organization_id', 'source_id'])
@Index('IDX_lineage_edge_org_target', ['organization_id', 'target_id'])
@Index('IDX_lineage_edge_type', ['relationship_type'])
export class DataLineageEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 36 })
  source_id: string;

  @Column({ length: 36 })
  target_id: string;

  @Column({ type: 'varchar', length: 20 })
  relationship_type: LineageRelationshipType;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 1.0 })
  confidence_score: number;

  @CreateDateColumn()
  created_at: Date;
}