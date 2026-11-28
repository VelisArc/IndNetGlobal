import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SearchIndex } from './search-index.entity';

export enum SearchQueryType {
  KEYWORD = 'keyword',
  SEMANTIC = 'semantic',
  HYBRID = 'hybrid',
  FACETED = 'faceted',
  AUTOCOMPLETE = 'autocomplete',
  SIMILARITY = 'similarity',
  GEO = 'geo',
  FILTERED = 'filtered',
  VOICE = 'voice',
  IMAGE = 'image',
}

export enum SearchQueryStatus {
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIAL = 'partial',
  CACHED = 'cached',
  TIMEOUT = 'timeout',
}

@Entity('search_queries')
@Index(['organizationId', 'userId', 'createdAt'])
@Index(['organizationId', 'indexId', 'createdAt'])
@Index(['organizationId', 'queryType'])
@Index(['organizationId', 'status'])
export class SearchQuery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  queryText: string;

  @Column({ type: 'jsonb', nullable: true })
  parsedQuery: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  facets: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sort: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  vector: number[];

  @Column({
    type: 'enum',
    enum: SearchQueryType,
    default: SearchQueryType.KEYWORD,
  })
  queryType: SearchQueryType;

  @Column({ nullable: true })
  indexId: string;

  @ManyToOne(() => SearchIndex, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'index_id' })
  index: SearchIndex;

  @Column({ default: 0 })
  resultsCount: number;

  @Column({ default: 0 })
  totalHits: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  tookMs: number;

  @Column({ default: 0 })
  page: number;

  @Column({ default: 20 })
  limit: number;

  @Column({
    type: 'enum',
    enum: SearchQueryStatus,
    default: SearchQueryStatus.COMPLETED,
  })
  status: SearchQueryStatus;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  suggestions: string[];

  @Column({ type: 'jsonb', nullable: true })
  corrections: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  aggregations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  highlights: Record<string, any>;

  @Column({ default: false })
  clicked: boolean;

  @Column({ nullable: true })
  clickedResultId: string;

  @Column({ nullable: true })
  clickedPosition: number;

  @Column({ type: 'jsonb', default: {} })
  context: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'session_id' })
  session: User;

  @Column({ nullable: true })
  sessionId: string;

  @Column({ nullable: true })
  requestId: string;

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @CreateDateColumn()
  createdAt: Date;
}