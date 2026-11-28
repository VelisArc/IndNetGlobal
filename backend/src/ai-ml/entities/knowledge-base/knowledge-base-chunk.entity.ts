import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { KnowledgeBaseDocumentEntity } from './knowledge-base-document.entity';

@Entity('knowledge_base_chunks')
@Index(['document_id', 'chunk_index'])
@Index(['knowledge_base_id', 'embedding_model'])
@Index(['organization_id'])
export class KnowledgeBaseChunkEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  knowledge_base_id: string;

  @Column({ type: 'uuid' })
  document_id: string;

  @ManyToOne(() => KnowledgeBaseDocumentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document: KnowledgeBaseDocumentEntity;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'int' })
  chunk_index: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int', default: 0 })
  token_count: number;

  @Column({ length: 100, nullable: true })
  embedding_model: string;

  @Column({ type: 'jsonb', nullable: true })
  embedding: number[];

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ length: 100, nullable: true })
  section_title: string;

  @Column({ length: 100, nullable: true })
  section_path: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
