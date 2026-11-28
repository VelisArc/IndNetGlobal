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
import { KnowledgeBaseEntity } from './knowledge-base.entity';

export enum DocumentProcessingStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
}

export enum DocumentSourceType {
  UPLOAD = 'upload',
  CATALOG = 'catalog',
  CONTRACT = 'contract',
  SPECIFICATION = 'specification',
  EMAIL = 'email',
  WEB = 'web',
  API = 'api',
  MANUAL = 'manual',
}

@Entity('knowledge_base_documents')
@Index(['knowledge_base_id', 'status'])
@Index(['knowledge_base_id', 'source_type'])
@Index(['organization_id', 'status'])
export class KnowledgeBaseDocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  knowledge_base_id: string;

  @ManyToOne(() => KnowledgeBaseEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'knowledge_base_id' })
  knowledge_base: KnowledgeBaseEntity;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DocumentSourceType,
    default: DocumentSourceType.UPLOAD,
  })
  source_type: DocumentSourceType;

  @Column({ length: 500, nullable: true })
  source_url: string;

  @Column({ length: 100, nullable: true })
  source_id: string;

  @Column({ length: 100, nullable: true })
  file_name: string;

  @Column({ length: 100, nullable: true })
  mime_type: string;

  @Column({ type: 'bigint', nullable: true })
  file_size: number;

  @Column({ length: 64, nullable: true })
  content_hash: string;

  @Column({
    type: 'enum',
    enum: DocumentProcessingStatus,
    default: DocumentProcessingStatus.PENDING,
  })
  status: DocumentProcessingStatus;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  chunk_count: number;

  @Column({ type: 'int', default: 0 })
  token_count: number;

  @Column({ type: 'text', nullable: true })
  processing_error: string;

  @Column({ type: 'timestamp', nullable: true })
  processed_at: Date;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  previous_version_id: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
