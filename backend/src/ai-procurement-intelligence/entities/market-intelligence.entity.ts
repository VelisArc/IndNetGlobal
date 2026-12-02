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
import { SpendCategory } from './spend-category.entity';
import { User } from '../../iam/entities/user.entity';

export enum MarketIntelligenceType {
  MARKET_SIZE = 'market_size',
  MARKET_GROWTH = 'market_growth',
  COMPETITIVE_LANDSCAPE = 'competitive_landscape',
  PRICE_TRENDS = 'price_trends',
  TECHNOLOGY_TRENDS = 'technology_trends',
  REGULATORY_CHANGES = 'regulatory_changes',
  SUPPLIER_LANDSCAPE = 'supplier_landscape',
  DEMAND_DRIVERS = 'demand_drivers',
  BARRIERS_TO_ENTRY = 'barriers_to_entry',
  SUBSTITUTE_THREATS = 'substitute_threats',
}

export enum MarketIntelligenceSource {
  PRIMARY_RESEARCH = 'primary_research',
  SECONDARY_RESEARCH = 'secondary_research',
  MARKET_REPORTS = 'market_reports',
  INDUSTRY_ASSOCIATIONS = 'industry_associations',
  GOVERNMENT_DATA = 'government_data',
  FINANCIAL_REPORTS = 'financial_reports',
  NEWS_MEDIA = 'news_media',
  EXPERT_INTERVIEWS = 'expert_interviews',
  SUPPLIER_BRIEFINGS = 'supplier_briefings',
  TRADE_SHOWS = 'trade_shows',
  INTERNAL_DATA = 'internal_data',
  AI_ANALYSIS = 'ai_analysis',
}

@Entity('ai_market_intelligence')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'source'])
@Index(['organization_id', 'published_date'])
export class MarketIntelligence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'category_id', type: 'uuid', nullable: true })
  category_id: string;

  @ManyToOne(() => SpendCategory)
  @JoinColumn({ name: 'category_id' })
  category: SpendCategory;

  @Column({ name: 'type', type: 'simple-enum', enum: MarketIntelligenceType })
  type: MarketIntelligenceType;

  @Column({ name: 'source', type: 'simple-enum', enum: MarketIntelligenceSource })
  source: MarketIntelligenceSource;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'summary', type: 'text' })
  summary: string;

  @Column({ name: 'detailed_analysis', type: 'text', nullable: true })
  detailed_analysis: string;

  @Column({ name: 'published_date', type: Date })
  published_date: Date;

  @Column({ name: 'effective_from', type: Date, nullable: true })
  effective_from: Date;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effective_to: Date;

  @Column({ name: 'region', type: 'varchar', length: 100, nullable: true })
  region: string;

  @Column({ name: 'country', type: 'varchar', length: 100, nullable: true })
  country: string;

  @Column({ name: 'market_size_value', type: 'decimal', precision: 18, scale: 2, nullable: true })
  market_size_value: number;

  @Column({ name: 'market_size_currency', type: 'varchar', length: 3, default: 'USD' })
  market_size_currency: string;

  @Column({ name: 'market_growth_rate', type: 'decimal', precision: 5, scale: 2, nullable: true })
  market_growth_rate: number;

  @Column({ name: 'forecast_period_years', type: 'int', nullable: true })
  forecast_period_years: number;

  @Column({ name: 'key_players', type: 'simple-json', default: '[]' })
  key_players: any[];

  @Column({ name: 'market_share_data', type: 'simple-json', default: '{}' })
  market_share_data: Record<string, any>;

  @Column({ name: 'price_trends', type: 'simple-json', default: '[]' })
  price_trends: any[];

  @Column({ name: 'technology_trends', type: 'simple-json', default: '[]' })
  technology_trends: any[];

  @Column({ name: 'regulatory_changes', type: 'simple-json', default: '[]' })
  regulatory_changes: any[];

  @Column({ name: 'demand_drivers', type: 'simple-json', default: '[]' })
  demand_drivers: any[];

  @Column({ name: 'supply_drivers', type: 'simple-json', default: '[]' })
  supply_drivers: any[];

  @Column({ name: 'barriers_to_entry', type: 'simple-json', default: '[]' })
  barriers_to_entry: any[];

  @Column({ name: 'substitute_products', type: 'simple-json', default: '[]' })
  substitute_products: any[];

  @Column({ name: 'swot_analysis', type: 'simple-json', default: '{}' })
  swot_analysis: Record<string, any>;

  @Column({ name: 'porter_five_forces', type: 'simple-json', default: '{}' })
  porter_five_forces: Record<string, any>;

  @Column({ name: 'implications', type: 'simple-json', default: '[]' })
  implications: any[];

  @Column({ name: 'recommendations', type: 'simple-json', default: '[]' })
  recommendations: any[];

  @Column({ name: 'confidence_level', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_level: number;

  @Column({ name: 'data_quality_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  data_quality_score: number;

  @Column({ name: 'relevance_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  relevance_score: number;

  @Column({ name: 'actionability_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  actionability_score: number;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'source_url', type: 'varchar', length: 500, nullable: true })
  source_url: string;

  @Column({ name: 'source_document', type: 'varchar', length: 255, nullable: true })
  source_document: string;

  @Column({ name: 'analyst', type: 'varchar', length: 100, nullable: true })
  analyst: string;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ name: 'reviewed_at', type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}
