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
import { GraphEntity } from './graph-entity.entity';

export enum RelationshipType {
  SUPPLIES = 'supplies',
  MANUFACTURES = 'manufactures',
  DISTRIBUTES = 'distributes',
  PURCHASES_FROM = 'purchases_from',
  SELLS_TO = 'sells_to',
  PART_OF = 'part_of',
  CONTAINS = 'contains',
  REQUIRES = 'requires',
  PRODUCES = 'produces',
  CONSUMES = 'consumes',
  LOCATED_AT = 'located_at',
  OWNS = 'owns',
  MANAGES = 'manages',
  WORKS_FOR = 'works_for',
  PARTNERS_WITH = 'partners_with',
  COMPETES_WITH = 'competes_with',
  REGULATES = 'regulates',
  COMPLIES_WITH = 'complies_with',
  CERTIFIES = 'certifies',
  DEPENDS_ON = 'depends_on',
  TRIGGERS = 'triggers',
  PRECEDES = 'precedes',
  FOLLOWS = 'follows',
  SIMILAR_TO = 'similar_to',
  RELATED_TO = 'related_to',
  ALIAS_OF = 'alias_of',
  DUPLICATE_OF = 'duplicate_of',
  DERIVED_FROM = 'derived_from',
  VERSION_OF = 'version_of',
  REPLACES = 'replaces',
  REPLACED_BY = 'replaced_by',
  CUSTOM = 'custom',
}

export enum RelationshipDirection {
  DIRECTED = 'directed',
  UNDIRECTED = 'undirected',
  BIDIRECTIONAL = 'bidirectional',
}

export enum RelationshipStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PROPOSED = 'proposed',
  VERIFIED = 'verified',
  DISPUTED = 'disputed',
  DEPRECATED = 'deprecated',
}

@Entity('graph_relationships')
@Index(['organizationId', 'relationshipType'])
@Index(['organizationId', 'status'])
@Index(['sourceEntityId', 'targetEntityId'])
@Index(['organizationId', 'sourceEntityId'])
@Index(['organizationId', 'targetEntityId'])
export class GraphRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid' })
  sourceEntityId: string;

  @ManyToOne(() => GraphEntity)
  @JoinColumn({ name: 'source_entity_id' })
  sourceEntity: GraphEntity;

  @Column({ type: 'uuid' })
  targetEntityId: string;

  @ManyToOne(() => GraphEntity)
  @JoinColumn({ name: 'target_entity_id' })
  targetEntity: GraphEntity;

  @Column({ type: 'varchar', length: 50 })
  relationshipType: RelationshipType;

  @Column({ type: 'varchar', length: 20, default: 'directed' })
  direction: RelationshipDirection;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'float', default: 1.0 })
  weight: number;

  @Column({ type: 'float', default: 1.0 })
  confidence: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: RelationshipStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sourceId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sourceSystem: string;

  @Column({ type: 'simple-json', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: Date, nullable: true })
  validFrom: Date;

  @Column({ type: Date, nullable: true })
  validTo: Date;

  @Column({ type: Date, nullable: true })
  verifiedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  verifiedBy: string;

  @Column({ type: 'int', default: 0 })
  verificationCount: number;

  @Column({ type: 'boolean', default: false })
  inferred: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  inferenceMethod: string;

  @Column({ type: 'float', nullable: true })
  inferenceConfidence: number;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}