import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { VectorIndexEntity } from './vector-index.entity';

export enum SearchType {
  SEMANTIC = 'semantic',
  KEYWORD = 'keyword',
  HYBRID = 'hybrid',
  FILTERED = 'filtered',
  SIMILARITY = 'similarity',
  RECOMMENDATION = 'recommendation',
}

export enum SearchSource {
  UI_SEARCH = 'ui_search',
  API = 'api',
  CHAT = 'chat',
  WORKFLOW = 'workflow',
  AUTOMATION = 'automation',
  AI_AGENT = 'ai_agent',
  RECOMMENDATION_ENGINE = 'recommendation_engine',
}

@Entity('search_analytics')
@Index(['organizationId', 'createdAt'])
@Index(['organizationId', 'searchType'])
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'queryHash'])
export class SearchAnalyticsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  sessionId: string;

  @Column({ type: 'text' })
  query: string;

  /**
   * The query the engine actually executed after the rewrite stage.
   *
   * Keeping the rewritten form makes the effectiveness of the query
   * rewriter measurable: without it there is no way to tell a search that
   * matched because of a good rewrite from one that matched by accident.
   */
  @Column({ type: 'text', nullable: true })
  rewrittenQuery: string;

  @Column({ type: 'varchar', length: 64 })
  queryHash: string;

  @Column({ type: 'varchar', length: 20 })
  searchType: SearchType;

  @Column({ type: 'varchar', length: 30 })
  source: SearchSource;

  @Column({ type: 'uuid', nullable: true })
  indexId: string;

  @ManyToOne(() => VectorIndexEntity)
  @JoinColumn({ name: 'index_id' })
  index: VectorIndexEntity;

  @Column({ type: 'int', default: 10 })
  topK: number;

  @Column({ type: 'float', default: 0.7 })
  similarityThreshold: number;

  @Column({ type: 'simple-json', nullable: true })
  filters: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  resultsCount: number;

  @Column({ type: 'float', nullable: true })
  topScore: number;

  @Column({ type: 'float', nullable: true })
  avgScore: number;

  @Column({ type: 'int', default: 0 })
  clickedResultIndex: number;

  @Column({ type: 'boolean', default: false })
  hadClick: boolean;

  @Column({ type: 'boolean', default: false })
  hadConversion: boolean;

  @Column({ type: 'int', default: 0 })
  latencyMs: number;

  @Column({ type: 'int', default: 0 })
  embeddingLatencyMs: number;

  @Column({ type: 'int', default: 0 })
  searchLatencyMs: number;

  @Column({ type: 'int', default: 0 })
  rerankLatencyMs: number;

  @Column({ type: 'simple-json', nullable: true })
  clickedResults: string[];

  @Column({ type: 'simple-json', nullable: true })
  userFeedback: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ type: 'boolean', default: false })
  isTestQuery: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  abTestVariant: string;
}