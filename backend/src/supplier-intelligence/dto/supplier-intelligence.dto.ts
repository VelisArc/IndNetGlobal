import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsUUID,
  IsDateString,
  ValidateNested,
  IsArray,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SupplierAssessmentRequestDto {
  @ApiProperty({ description: 'Supplier ID to assess' })
  @IsUUID()
  supplierId: string;

  @ApiProperty({ description: 'Type of assessment', enum: ['full', 'financial', 'operational', 'quality', 'esg', 'risk'] })
  @IsEnum(['full', 'financial', 'operational', 'quality', 'esg', 'risk'])
  assessmentType: 'full' | 'financial' | 'operational' | 'quality' | 'esg' | 'risk';

  @ApiPropertyOptional({ description: 'Force refresh even if recent assessment exists' })
  @IsOptional()
  @IsBoolean()
  forceRefresh?: boolean;
}

export class SupplierComparisonRequestDto {
  @ApiProperty({ description: 'Array of supplier IDs to compare', type: [String] })
  @IsArray()
  @IsUUID('4', { each: true })
  supplierIds: string[];

  @ApiPropertyOptional({ description: 'Specific metrics to compare', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  metrics?: string[];

  @ApiPropertyOptional({ description: 'Period for comparison (YYYY-MM)' })
  @IsOptional()
  @IsString()
  period?: string;
}

export class RiskSignalConfigDto {
  @ApiProperty({ description: 'Signal types to monitor', type: [String] })
  @IsArray()
  @IsString({ each: true })
  signalTypes: string[];

  @ApiProperty({ description: 'Severity thresholds per signal type' })
  @ValidateNested()
  @Type(() => Object)
  severityThresholds: Record<string, number>;

  @ApiPropertyOptional({ description: 'Auto-create tasks for signals' })
  @IsOptional()
  @IsBoolean()
  autoCreateTasks?: boolean;

  @ApiPropertyOptional({ description: 'Notification channels', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationChannels?: string[];
}

export class MarketIntelligenceDto {
  @ApiProperty({ description: 'Type of intelligence', enum: ['news', 'financial_report', 'market_analysis', 'competitor_intel', 'regulatory', 'technology', 'ma_activity', 'capacity_change'] })
  @IsEnum(['news', 'financial_report', 'market_analysis', 'competitor_intel', 'regulatory', 'technology', 'ma_activity', 'capacity_change'])
  intelligenceType: 'news' | 'financial_report' | 'market_analysis' | 'competitor_intel' | 'regulatory' | 'technology' | 'ma_activity' | 'capacity_change';

  @ApiProperty({ description: 'Title of the intelligence item' })
  @IsString()
  title: string;

  @ApiProperty({ description: 'Summary of the intelligence' })
  @IsString()
  summary: string;

  @ApiPropertyOptional({ description: 'Full content' })
  @IsOptional()
  @IsString()
  fullContent?: string;

  @ApiProperty({ description: 'Source of the intelligence' })
  @IsString()
  source: string;

  @ApiProperty({ description: 'Source URL' })
  @IsString()
  sourceUrl: string;

  @ApiProperty({ description: 'Publication date (ISO string)' })
  @IsDateString()
  publishedAt: string;

  @ApiProperty({ description: 'Sentiment', enum: ['positive', 'negative', 'neutral'] })
  @IsEnum(['positive', 'negative', 'neutral'])
  sentiment: 'positive' | 'negative' | 'neutral';

  @ApiProperty({ description: 'Relevance score (0-1)' })
  @IsNumber()
  @Min(0)
  @Max(1)
  relevanceScore: number;
}

export class RiskSignalActionDto {
  @ApiProperty({ description: 'Action to take', enum: ['acknowledge', 'resolve', 'false_positive', 'supersede'] })
  @IsEnum(['acknowledge', 'resolve', 'false_positive', 'supersede'])
  action: 'acknowledge' | 'resolve' | 'false_positive' | 'supersede';

  @ApiPropertyOptional({ description: 'Resolution notes' })
  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}

export class ScorecardReviewDto {
  @ApiProperty({ description: 'Whether the scorecard is approved' })
  @IsBoolean()
  approved: boolean;

  @ApiPropertyOptional({ description: 'Review comments' })
  @IsOptional()
  @IsString()
  comments?: string;

  @ApiPropertyOptional({ description: 'Next review date (ISO string)' })
  @IsOptional()
  @IsDateString()
  nextReviewDate?: string;
}

export class SupplierFilterDto {
  @ApiPropertyOptional({ description: 'Risk tier filter', enum: ['critical', 'high', 'medium', 'low', 'minimal'] })
  @IsOptional()
  @IsEnum(['critical', 'high', 'medium', 'low', 'minimal'])
  riskTier?: 'critical' | 'high' | 'medium' | 'low' | 'minimal';

  @ApiPropertyOptional({ description: 'Strategic tier filter', enum: ['strategic', 'preferred', 'standard', 'transactional', 'phase_out'] })
  @IsOptional()
  @IsEnum(['strategic', 'preferred', 'standard', 'transactional', 'phase_out'])
  strategicTier?: 'strategic' | 'preferred' | 'standard' | 'transactional' | 'phase_out';

  @ApiPropertyOptional({ description: 'Engagement status filter', enum: ['active', 'under_review', 'probation', 'suspended', 'terminated'] })
  @IsOptional()
  @IsEnum(['active', 'under_review', 'probation', 'suspended', 'terminated'])
  engagementStatus?: 'active' | 'under_review' | 'probation' | 'suspended' | 'terminated';

  @ApiPropertyOptional({ description: 'Minimum overall score' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minScore?: number;

  @ApiPropertyOptional({ description: 'Maximum overall score' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxScore?: number;

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Page size', default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class RiskSignalFilterDto {
  @ApiPropertyOptional({ description: 'Supplier ID filter' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({ description: 'Signal type filter', enum: ['financial', 'operational', 'quality', 'delivery', 'compliance', 'esg', 'geopolitical', 'cyber', 'reputational', 'market'] })
  @IsOptional()
  @IsEnum(['financial', 'operational', 'quality', 'delivery', 'compliance', 'esg', 'geopolitical', 'cyber', 'reputational', 'market'])
  signalType?: 'financial' | 'operational' | 'quality' | 'delivery' | 'compliance' | 'esg' | 'geopolitical' | 'cyber' | 'reputational' | 'market';

  @ApiPropertyOptional({ description: 'Severity filter', enum: ['info', 'low', 'medium', 'high', 'critical'] })
  @IsOptional()
  @IsEnum(['info', 'low', 'medium', 'high', 'critical'])
  severity?: 'info' | 'low' | 'medium' | 'high' | 'critical';

  @ApiPropertyOptional({ description: 'Status filter', enum: ['open', 'acknowledged', 'investigating', 'mitigating', 'resolved', 'false_positive', 'superseded'] })
  @IsOptional()
  @IsEnum(['open', 'acknowledged', 'investigating', 'mitigating', 'resolved', 'false_positive', 'superseded'])
  status?: 'open' | 'acknowledged' | 'investigating' | 'mitigating' | 'resolved' | 'false_positive' | 'superseded';

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Page size', default: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class SupplierIntelligenceProfileResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  supplier_id: string;

  @ApiProperty()
  overall_score: number;

  @ApiProperty()
  financial_health_score: number;

  @ApiProperty()
  operational_excellence_score: number;

  @ApiProperty()
  quality_score: number;

  @ApiProperty()
  delivery_reliability_score: number;

  @ApiProperty()
  innovation_score: number;

  @ApiProperty()
  esg_score: number;

  @ApiProperty()
  relationship_strength_score: number;

  @ApiProperty()
  strategic_alignment_score: number;

  @ApiProperty()
  risk_tier: string;

  @ApiProperty()
  strategic_tier: string;

  @ApiProperty()
  engagement_status: string;

  @ApiProperty()
  financial_intelligence: any;

  @ApiProperty()
  operational_intelligence: any;

  @ApiProperty()
  quality_intelligence: any;

  @ApiProperty()
  esg_intelligence: any;

  @ApiProperty()
  relationship_intelligence: any;

  @ApiProperty()
  innovation_intelligence: any;

  @ApiProperty()
  ai_insights: any;

  @ApiProperty()
  benchmarks: any;

  @ApiProperty()
  performance_history: any[];

  @ApiProperty()
  last_full_assessment: Date;

  @ApiProperty()
  next_assessment_due: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}

export class SupplierScorecardResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  supplier_id: string;

  @ApiProperty()
  period: string;

  @ApiProperty()
  scorecard_type: string;

  @ApiProperty()
  category_scores: any;

  @ApiProperty()
  overall_weighted_score: number;

  @ApiProperty()
  rating: string;

  @ApiProperty()
  detailed_metrics: any;

  @ApiProperty()
  incidents: any[];

  @ApiProperty()
  improvement_actions: any[];

  @ApiProperty()
  review: any;

  @ApiProperty()
  created_at: Date;
}

export class RiskSignalResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  supplier_id: string;

  @ApiProperty()
  signal_type: string;

  @ApiProperty()
  severity: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  signal_data: any;

  @ApiProperty()
  impact_assessment: any;

  @ApiProperty()
  recommended_actions: any[];

  @ApiProperty()
  status: string;

  @ApiProperty()
  assigned_to: string;

  @ApiProperty()
  detected_at: Date;

  @ApiProperty()
  acknowledged_at: Date;

  @ApiProperty()
  resolved_at: Date;

  @ApiProperty()
  created_at: Date;
}

export class MarketIntelligenceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  supplier_id: string;

  @ApiProperty()
  intelligence_type: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  summary: string;

  @ApiProperty()
  metadata: any;

  @ApiProperty()
  impact_analysis: any;

  @ApiProperty()
  status: string;

  @ApiProperty()
  created_at: Date;
}

export class SupplierComparisonResponseDto {
  @ApiProperty()
  suppliers: any[];

  @ApiProperty()
  benchmarks: any;
}

export class SupplierBenchmarksResponseDto {
  @ApiProperty()
  total_suppliers: number;

  @ApiProperty()
  by_risk_tier: Record<string, number>;

  @ApiProperty()
  by_strategic_tier: Record<string, number>;

  @ApiProperty()
  score_distribution: any;

  @ApiProperty()
  top_performers: any[];

  @ApiProperty()
  at_risk: any[];
}

export * from './supplier-intelligence.dto';