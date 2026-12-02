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
import { Organization } from '../../iam/entities/organization.entity';

export enum VectorContentType {
  PRODUCT = 'product',
  DOCUMENT = 'document',
  KNOWLEDGE_BASE = 'knowledge_base',
  CHAT_MESSAGE = 'chat_message',
  SUPPLIER_PROFILE = 'supplier_profile',
  CATALOG_ITEM = 'catalog_item',
  WORKFLOW_DEFINITION = 'workflow_definition',
  CONTRACT = 'contract',
  RFQ = 'rfq',
  PURCHASE_ORDER = 'purchase_order',
  INVENTORY_ITEM = 'inventory_item',
  SHIPMENT = 'shipment',
  QUALITY_REPORT = 'quality_report',
  COMPLIANCE_DOC = 'compliance_doc',
  FINANCIAL_DOC = 'financial_doc',
  CUSTOM = 'custom',
}

export enum EmbeddingModel {
  TEXT_EMBEDDING_3_SMALL = 'text-embedding-3-small',
  TEXT_EMBEDDING_3_LARGE = 'text-embedding-3-large',
  TEXT_EMBEDDING_ADA_002 = 'text-embedding-ada-002',
  COHERE_EMBED_V3 = 'cohere-embed-v3',
  VOYAGE_2 = 'voyage-2',
  BGE_LARGE = 'bge-large-en-v1.5',
  E5_LARGE = 'e5-large-v2',
  INSTRUCTOR_XL = 'instructor-xl',
  CUSTOM = 'custom',
}

@Entity('vector_search_documents')
@Index(['organization_id', 'content_type'])
@Index(['organization_id', 'entity_id', 'entity_type'])
@Index(['organization_id', 'created_at'])
export class VectorSearchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  content_type: VectorContentType;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ type: 'varchar', length: 100 })
  entity_type: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  embedding: number[];

  @Column({ type: 'varchar', length: 100, nullable: true })
  embedding_model: string;

  @Column({ type: 'int', default: 1536 })
  embedding_dimension: number;

  @Column({ type: 'float', default: 0 })
  quality_score: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_deleted: boolean;

  @Column({ type: 'simple-json', nullable: true })
  custom_fields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  last_indexed_at: Date;

  @Column({ type: 'int', default: 0 })
  search_count: number;

  @Column({ type: 'float', default: 0 })
  avg_relevance_score: number;
}