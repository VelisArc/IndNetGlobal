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

export enum GraphEntityType {
  PRODUCT = 'product',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
  COMPONENT = 'component',
  MATERIAL = 'material',
  FACILITY = 'facility',
  PERSON = 'person',
  ORGANIZATION = 'organization',
  CONTRACT = 'contract',
  ORDER = 'order',
  SHIPMENT = 'shipment',
  INVOICE = 'invoice',
  DOCUMENT = 'document',
  PROCESS = 'process',
  EVENT = 'event',
  LOCATION = 'location',
  CATEGORY = 'category',
  BRAND = 'brand',
  SPECIFICATION = 'specification',
  REGULATION = 'regulation',
  CERTIFICATION = 'certification',
  RISK = 'risk',
  OPPORTUNITY = 'opportunity',
  CUSTOM = 'custom',
}

export enum GraphEntityStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
  MERGED = 'merged',
  DELETED = 'deleted',
}

@Entity('graph_entities')
@Index(['organizationId', 'entityType'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'sourceId', 'sourceSystem'])
@Index(['organizationId', 'name'])
export class GraphEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'varchar', length: 50 })
  entityType: GraphEntityType;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sourceId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sourceSystem: string;

  @Column({ type: 'simple-json', nullable: true })
  properties: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  embeddings: Record<string, number[]>;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: GraphEntityStatus;

  @Column({ type: 'float', default: 1.0 })
  confidence: number;

  @Column({ type: 'uuid', nullable: true })
  masterEntityId: string;

  @Column({ type: 'boolean', default: false })
  isMaster: boolean;

  @Column({ type: 'int', default: 0 })
  mergeCount: number;

  @Column({ type: 'simple-json', nullable: true })
  mergedFrom: string[];

  @Column({ type: 'simple-json', nullable: true })
  aliases: string[];

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  categories: string[];

  @Column({ type: Date, nullable: true })
  lastResolvedAt: Date;

  @Column({ type: Date, nullable: true })
  lastUpdatedAt: Date;

  /**
   * Principal that last changed this entity. Recorded so that destructive
   * operations such as a merge can be attributed.
   */
  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'bigint', default: 0 })
  degreeCentrality: number;

  @Column({ type: 'float', default: 0 })
  betweennessCentrality: number;

  @Column({ type: 'float', default: 0 })
  closenessCentrality: number;

  @Column({ type: 'float', default: 0 })
  pageRank: number;

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;
}