import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiDocument } from './ai-document.entity';

export type AiChunkSource = 'text' | 'table' | 'image_ocr' | 'heading';

@Entity('ai_document_chunks')
@Index(['document_id', 'chunk_index'])
export class AiDocumentChunk {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'uuid' })
  @Index()
  document_id!: string;

  @ManyToOne(() => AiDocument)
  @JoinColumn({ name: 'document_id' })
  document!: AiDocument;

  @Column({ type: 'int' })
  chunk_index!: number;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'simple-array', nullable: true })
  embedding?: number[];

  @Column({ type: 'varchar', length: 30, default: 'text' })
  source: AiChunkSource = 'text';

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  token_count!: number;

  @CreateDateColumn()
  created_at!: Date;
}
