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

export enum EmbeddingSourceType {
  PRODUCT = 'product',
  SUPPLIER_PROFILE = 'supplier_profile',
  INQUIRY = 'inquiry',
  QUOTE = 'quote',
  PURCHASE_ORDER = 'purchase_order',
  DOCUMENT = 'document',
  CHAT_MESSAGE = 'chat_message',
  BLUEPRINT = 'blueprint',
  BOM_ITEM = 'bom_item',
  COMPANY_PROFILE = 'company_profile',
  CATEGORY = 'category',
  BRAND = 'brand',
  KNOWLEDGE_BASE = 'knowledge_base',
  CONTRACT = 'contract',
  INVOICE = 'invoice',
  SHIPMENT = 'shipment',
  INVENTORY_ITEM = 'inventory_item',
  USER_PROFILE = 'user_profile',
  CUSTOM = 'custom',
}

export enum EmbeddingModel {
  TEXT_EMBEDDING_3_SMALL = 'text-embedding-3-small',
  TEXT_EMBEDDING_3_LARGE = 'text-embedding-3-large',
  TEXT_EMBEDDING_ADA_002 = 'text-embedding-ada-002',
  VOYAGE_3 = 'voyage-3',
  VOYAGE_3_LARGE = 'voyage-3-large',
  COHERE_EMBED_V3 = 'cohere-embed-v3',
  BGE_LARGE_EN_V1_5 = 'bge-large-en-v1.5',
  E5_LARGE_V2 = 'e5-large-v2',
  INSTRUCTOR_XL = 'instructor-xl',
  GTE_LARGE = 'gte-large',
  CUSTOM = 'custom',
}

@Entity('ai_embeddings')
@Index(['organization_id', 'source_type', 'source_id'])
@Index(['organization_id', 'model'])
@Index(['source_type', 'source_id'])
export class Embedding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: EmbeddingSourceType,
  })
  source_type: EmbeddingSourceType;

  @Column()
  source_id: string;

  @Column({
    type: 'enum',
    enum: EmbeddingModel,
  })
  model: EmbeddingModel;

  @Column({ type: 'int' })
  dimensions: number;

  @Column({ type: 'text' })
  content_hash: string;

  @Column({ type: 'text', nullable: true })
  content_preview: string;

  @Column('simple-json')
  metadata: Record<string, any>;

  @Column({ type: 'float', array: true })
  vector: number[];

  @Column({ type: 'float', nullable: true })
  magnitude: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface EmbeddingSearchResult {
  embedding: Embedding;
  similarity: number;
  distance: number;
}

export interface EmbeddingBatchRequest {
  organization_id: string;
  source_type: EmbeddingSourceType;
  items: Array<{
    source_id: string;
    content: string;
    metadata?: Record<string, any>;
  }>;
  model?: EmbeddingModel;}

export interface SemanticSearchRequest {
  organization_id: string;
  query: string;
  source_types?: EmbeddingSourceType[];
  model?: EmbeddingModel;
  limit?: number;
  threshold?: number;
  filters?: Record<string, any>;
}

export interface RAGRequest {
  organization_id: string;
  query: string;
  source_types?: EmbeddingSourceType[];
  model?: EmbeddingModel;
  top_k?: number;
  temperature?: number;
  max_tokens?: number;
  system_prompt?: string;
  include_citations?: boolean;
}
