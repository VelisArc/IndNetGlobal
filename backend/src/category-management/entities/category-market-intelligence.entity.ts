import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Category } from './category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum MarketIntelligenceType {
  MARKET_TREND = 'market_trend',
  PRICE_TREND = 'price_trend',
  TECHNOLOGY_TREND = 'technology_trend',
  REGULATORY_CHANGE = 'regulatory_change',
  SUPPLIER_NEWS = 'supplier_news',
  MERGER_ACQUISITION = 'merger_acquisition',
  CAPACITY_CHANGE = 'capacity_change',
  DEMAND_SHIFT = 'demand_shift',
  INNOVATION = 'innovation',
  SUSTAINABILITY = 'sustainability',
  GEOPOLITICAL = 'geopolitical',
  COMMODITY = 'commodity',
  CURRENCY = 'currency',
  TRADE_POLICY = 'trade_policy',
  COMPETITOR = 'competitor',
  CUSTOMER = 'customer',
}

export enum IntelligenceSource {
  MARKET_REPORT = 'market_report',
  NEWS = 'news',
  ANALYST_REPORT = 'analyst_report',
  SUPPLIER_COMMUNICATION = 'supplier_communication',
  INDUSTRY_EVENT = 'industry_event',
  GOVERNMENT_PUBLICATION = 'government_publication',
  TRADE_ASSOCIATION = 'trade_association',
  FINANCIAL_FILING = 'financial_filing',
  PATENT_FILING = 'patent_filing',
  SOCIAL_MEDIA = 'social_media',
  INTERNAL = 'internal',
  AI_GENERATED = 'ai_generated',
  THIRD_PARTY_API = 'third_party_api',
}

export enum IntelligenceRelevance {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum IntelligenceActionability {
  INFORMATIONAL = 'informational',
  MONITOR = 'monitor',
  PLAN = 'plan',
  ACT = 'act',
  URGENT = 'urgent',
}

@Entity('category_market_intelligence')
@Index(['organizationId', 'type'])
@Index(['categoryId', 'type'])
@Index(['organizationId', 'publishedDate'])
@Index(['relevance', 'actionability'])
export class CategoryMarketIntelligence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.marketIntelligence)
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  summary: string;

  @Column({ type: 'text', nullable: true })
  fullContent: string;

  @Column({ type: 'varchar', length: 50 })
  type: MarketIntelligenceType;

  @Column({ type: 'varchar', length: 50 })
  source: IntelligenceSource;

  @Column({ length: 500, nullable: true })
  sourceUrl: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  sourceName: string;

  @Column({ type: Date })
  publishedDate: Date;

  @Column({ type: 'varchar', length: 50, default: IntelligenceRelevance.MEDIUM })
  relevance: IntelligenceRelevance;

  @Column({ type: 'varchar', length: 50, default: IntelligenceActionability.INFORMATIONAL })
  actionability: IntelligenceActionability;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  confidenceLevel: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  relevanceScore: number;

  @Column({ type: 'simple-json', nullable: true })
  impactAssessment: {
    spendImpact?: number;
    supplierImpact?: number;
    priceImpact?: number;
    riskImpact?: number;
    opportunityImpact?: number;
    timelineImpact?: string;
    affectedCategories?: string[];
    affectedSuppliers?: string[];
    affectedRegions?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  keyEntities: {
    companies?: string[];
    people?: string[];
    products?: string[];
    technologies?: string[];
    regulations?: string[];
    regions?: string[];
    commodities?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  signals: Array<{
    type: string;
    strength: number;
    direction: string;
    description: string;
    evidence: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  recommendations: Array<{
    action: string;
    priority: string;
    rationale: string;
    effort: string;
    timeline: string;
    owner: string;
    dependencies: string[];
    expectedOutcome: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  geography: {
    global?: boolean;
    regions?: string[];
    countries?: string[];
    markets?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  timeHorizon: {
    immediate?: boolean;
    shortTerm?: boolean;
    mediumTerm?: boolean;
    longTerm?: boolean;
    specificDates?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  relatedIntelligence: string[];

  @Column({ type: 'simple-json', nullable: true })
  aiAnalysis: {
    summary?: string;
    keyInsights?: string[];
    sentiment?: string;
    topics?: string[];
    entities?: any[];
    predictions?: any[];
    confidenceScores?: Record<string, number>;
    modelVersion?: string;
    analyzedAt?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  distribution: {
    sentTo?: string[];
    channels?: string[];
    sentAt?: string;
    feedback?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  curatedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'curatedById' })
  curatedBy: User;

  @Column({ type: Date, nullable: true })
  curatedAt: Date;
}
