import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AiDocumentChunk } from './ai-document-chunk.entity';

export type AiDocumentStatus = 'uploading' | 'indexed' | 'indexing' | 'failed' | 'deleted';
export type AiDocumentKind = 'policy' | 'catalog' | 'contract' | 'invoice' | 'knowledge_base' | 'sop' | 'other';

@Entity('ai_documents')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'kind'])
export class AiDocument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  uploaded_by?: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'uploaded_by' })
  uploader?: User;

  @Column({ type: 'varchar', length: 500 })
  title!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  kind?: AiDocumentKind;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 500 })
  file_path!: string;

  @Column({ type: 'varchar', length: 200 })
  file_name!: string;

  @Column({ type: 'varchar', length: 100 })
  mime_type!: string;

  @Column({ type: 'bigint', nullable: true })
  file_size_bytes?: number;

  @Column({ type: 'varchar', length: 30, default: 'uploading' })
  status: AiDocumentStatus = 'uploading';

  @Column({ type: 'int', default: 0 })
  chunk_count!: number;

  @Column({ type: 'boolean', default: false })
  is_public!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToMany(() => AiDocumentChunk, (chunk) => chunk.document, { cascade: true, eager: false })
  chunks?: AiDocumentChunk[];
}
