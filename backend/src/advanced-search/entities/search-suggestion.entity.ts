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
import { SearchIndex } from './search-index.entity';

export enum SuggestionType {
  POPULAR = 'popular',
  PERSONALIZED = 'personalized',
  TRENDING = 'trending',
  RELATED = 'related',
  CORRECTION = 'correction',
  COMPLETION = 'completion',
  CATEGORY = 'category',
  BRAND = 'brand',
  SUPPLIER = 'supplier',
  PRODUCT = 'product',
  CUSTOM = 'custom',
}

export enum SuggestionSource {
  QUERY_LOGS = 'query_logs',
  CATALOG = 'catalog',
  USER_BEHAVIOR = 'user_behavior',
  ML_MODEL = 'ml_model',
  MANUAL = 'manual',
  EXTERNAL_API = 'external_api',
}

@Entity('search_suggestions')
@Index(['organizationId', 'indexId', 'type', 'text'], { unique: true })
@Index(['organizationId', 'type', 'score'])
@Index(['organizationId', 'source'])
export class SearchSuggestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 500 })
  text: string;

  @Column({ type: 'text', nullable: true })
  displayText: string;

  @Column({ type: 'jsonb', nullable: true })
  highlight: Record<string, any>;

  @Column({
    type: 'enum',
    enum: SuggestionType,
    default: SuggestionType.POPULAR,
  })
  type: SuggestionType;

  @Column({
    type: 'enum',
    enum: SuggestionSource,
    default: SuggestionSource.QUERY_LOGS,
  })
  source: SuggestionSource;

  @Column({ nullable: true })
  indexId: string;

  @ManyToOne(() => SearchIndex, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'index_id' })
  index: SearchIndex;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  score: number;

  @Column({ default: 0 })
  frequency: number;

  @Column({ default: 0 })
  clickCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  ctr: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  conversionRate: number;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: {} })
  filters: Record<string, any>;

  @Column({ default: 0 })
  boost: number;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ nullable: true })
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