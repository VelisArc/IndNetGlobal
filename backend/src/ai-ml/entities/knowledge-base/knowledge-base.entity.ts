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
import { Organization } from '../../../iam/entities/organization.entity';

export enum KnowledgeBaseStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
  PROCESSING = 'processing',
  ERROR = 'error',
}

export enum KnowledgeBaseType {
  DOCUMENTS = 'documents',
  CATALOG = 'catalog',
  CONTRACTS = 'contracts',
  SPECIFICATIONS = 'specifications',
  POLICIES = 'policies',
  FAQ = 'faq',
  CUSTOM = 'custom',
}

@Entity('knowledge_bases')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
export class KnowledgeBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: KnowledgeBaseType,
    default: KnowledgeBaseType.DOCUMENTS,
  })
  type: KnowledgeBaseType;

  @Column({
    type: 'enum',
    enum: KnowledgeBaseStatus,
    default: KnowledgeBaseStatus.ACTIVE,
  })
  status: KnowledgeBaseStatus;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  document_count: number;

  @Column({ type: 'bigint', default: 0 })
  total_chunks: number;

  @Column({ type: 'bigint', default: 0 })
  total_tokens: number;

  @Column({ type: 'timestamp', nullable: true })
  last_indexed_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'int', default: 0 })
  query_count: number;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
