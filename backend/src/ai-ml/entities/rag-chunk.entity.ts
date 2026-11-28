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

export enum ChunkStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum ChunkSourceType {
  DOCUMENT = 'document',
  WEBSITE = 'website',
  KNOWLEDGE_BASE = 'knowledge_base',
  CONTRACT = 'contract',
  INVOICE = 'invoice',
  EMAIL = 'email',
  CHAT_LOG = 'chat_log',
  PRODUCT_DESCRIPTION = 'product_description',
  SUPPLIER_PROFILE = 'supplier_profile',
  COMPANY_PROFILE = 'company_profile',
  FAQ = 'faq',
  MANUAL = 'manual',
  SPECIFICATION = 'specification',
  POLICY = 'policy',
  REGULATION = 'regulation',
  CUSTOM = 'custom',
}

@Entity('ai_rag_chunks')
@Index(['organization_id', 'source_type', 'source_id'])
@Index(['organization_id', 'status'])
@Index(['collection_name'])
export class RAGChunk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  collection_name: string;

  @Column({
    type: 'enum',
    enum: ChunkSourceType,
  })
  source_type: ChunkSourceType;

  @Column()
  source_id: string;

  @Column({ nullable: true })
  source_url: string;

  @Column({ type: 'int' })
  chunk_index: number;

  @Column({ type: 'int' })
  total_chunks: number;

  @Column('text')
  content: string;

  @Column({ type: 'int' })
  token_count: number;

  @Column({ type: 'int', nullable: true })
  character_count: number;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  embedding_id: string;

  @Column({
    type: 'enum',
    enum: ChunkStatus,
    default: ChunkStatus.PENDING,
  })
  status: ChunkStatus;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ nullable: true })
  processed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface RAGCollectionConfig {
  name: string;
  description?: string;
  organization_id: string;
  chunk_size?: number;
  chunk_overlap?: number;
  embedding_model?: string;
  enabled?: boolean;
}

export interface RAGIngestionRequest {
  organization_id: string;
  collection_name: string;
  source_type: ChunkSourceType;
  source_id: string;
  source_url?: string;
  content: string;
  metadata?: Record<string, any>;
  chunk_size?: number;
  chunk_overlap?: number;
}

export interface RAGSearchRequest {
  organization_id: string;
  collection_name: string;
  query: string;
  source_type?: ChunkSourceType;
  top_k?: number;
  threshold?: number;
  filters?: Record<string, any>;
  include_metadata?: boolean;
}

export interface RAGSearchResult {
  chunk: RAGChunk;
  score: number;
  content: string;
  metadata: Record<string, any>;
}
