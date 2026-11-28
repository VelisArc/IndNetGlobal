import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SearchIndexType {
  PRODUCTS = 'products',
  SUPPLIERS = 'suppliers',
  CONTRACTS = 'contracts',
  DOCUMENTS = 'documents',
  ORDERS = 'orders',
  INVENTORY = 'inventory',
  CUSTOMERS = 'customers',
  CATALOG = 'catalog',
  KNOWLEDGE_BASE = 'knowledge_base',
  CHAT_MESSAGES = 'chat_messages',
  AUDIT_LOGS = 'audit_logs',
  SHIPMENTS = 'shipments',
  INVOICES = 'invoices',
  CUSTOM = 'custom',
}

export enum SearchIndexStatus {
  ACTIVE = 'active',
  BUILDING = 'building',
  UPDATING = 'updating',
  ERROR = 'error',
  DISABLED = 'disabled',
  ARCHIVED = 'archived',
}

export enum SearchEngine {
  ELASTICSEARCH = 'elasticsearch',
  MEILISEARCH = 'meilisearch',
  TYPESENSE = 'typesense',
  POSTGRESQL_FTS = 'postgresql_fts',
  OPENSEARCH = 'opensearch',
  ALGOLIA = 'algolia',
  CUSTOM = 'custom',
}

@Entity('search_indexes')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'engine'])
export class SearchIndex {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SearchIndexType,
    default: SearchIndexType.CUSTOM,
  })
  type: SearchIndexType;

  @Column({
    type: 'enum',
    enum: SearchEngine,
    default: SearchEngine.POSTGRESQL_FTS,
  })
  engine: SearchEngine;

  @Column({ type: 'jsonb', default: {} })
  engineConfig: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  mapping: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  settings: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  analysisConfig: Record<string, any>;

  @Column({
    type: 'enum',
    enum: SearchIndexStatus,
    default: SearchIndexStatus.ACTIVE,
  })
  status: SearchIndexStatus;

  @Column({ type: 'jsonb', nullable: true })
  lastError: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  documentCount: number;

  @Column({ type: 'bigint', default: 0 })
  indexSizeBytes: number;

  @Column({ nullable: true })
  lastSyncedAt: Date;

  @Column({ nullable: true })
  lastOptimizedAt: Date;

  @Column({ default: true })
  isRealtime: boolean;

  @Column({ default: 60 })
  syncIntervalSeconds: number;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'jsonb', default: [] })
  synonyms: string[][];

  @Column({ type: 'jsonb', default: [] })
  stopWords: string[];

  @Column({ type: 'jsonb', default: {} })
  rankingRules: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  filterableAttributes: string[];

  @Column({ type: 'jsonb', default: {} })
  sortableAttributes: string[];

  @Column({ type: 'jsonb', default: {} })
  searchableAttributes: string[];

  @Column({ type: 'jsonb', default: {} })
  distinctAttribute: string;

  @Column({ type: 'jsonb', default: {} })
  typoTolerance: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  faceting: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
