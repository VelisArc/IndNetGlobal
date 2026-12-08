import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum BriefingType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  AD_HOC = 'ad_hoc',
  CRISIS = 'crisis',
  BOARD = 'board',
  INVESTOR = 'investor',
}

export enum BriefingStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum BriefingAudience {
  CEO = 'ceo',
  CFO = 'cfo',
  COO = 'coo',
  CTO = 'cto',
  CPO = 'cpo',
  CRO = 'cro',
  CISO = 'ciso',
  BOARD = 'board',
  INVESTORS = 'investors',
  EXECUTIVE_TEAM = 'executive_team',
  DEPARTMENT_HEADS = 'department_heads',
  ALL_HANDS = 'all_hands',
}

@Entity('executive_briefings')
@Index(['organization_id', 'briefing_type'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['audience'])
export class ExecutiveBriefingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({
    name: 'briefing_type',
    type: 'enum',
    enum: BriefingType,
  })
  briefing_type: BriefingType;

  @Column({
    name: 'status',
    type: 'enum',
    enum: BriefingStatus,
    default: BriefingStatus.DRAFT,
  })
  status: BriefingStatus;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'subtitle', length: 1000, nullable: true })
  subtitle: string;

  @Column({ name: 'period_start', type: 'date' })
  period_start: Date;

  @Column({ name: 'period_end', type: 'date' })
  period_end: Date;

  @Column({ name: 'audience', type: 'jsonb', default: [] })
  audience: BriefingAudience[];

  @Column({ name: 'executive_summary', type: 'text' })
  executive_summary: string;

  @Column({ name: 'key_highlights', type: 'jsonb', default: [] })
  key_highlights: Array<{
    title: string;
    description: string;
    impact: 'high' | 'medium' | 'low';
    trend: 'improving' | 'stable' | 'declining';
    metric?: string;
    value?: number;
    change_pct?: number;
  }>;

  @Column({ name: 'critical_alerts', type: 'jsonb', default: [] })
  critical_alerts: Array<{
    title: string;
    description: string;
    severity: 'critical' | 'high';
    module: string;
    recommended_action: string;
    deadline?: Date;
  }>;

  @Column({ name: 'kpi_dashboard', type: 'jsonb', default: {} })
  kpi_dashboard: Record<string, {
    current: number;
    previous: number;
    target: number;
    trend: 'up' | 'down' | 'flat';
    status: 'on_track' | 'at_risk' | 'off_track';
  }>;

  @Column({ name: 'module_summaries', type: 'jsonb', default: {} })
  module_summaries: Record<string, {
    status: 'healthy' | 'warning' | 'critical';
    summary: string;
    key_metrics: Record<string, any>;
    top_insights: string[];
  }>;

  @Column({ name: 'risk_landscape', type: 'jsonb', default: [] })
  risk_landscape: Array<{
    risk_id: string;
    title: string;
    category: string;
    likelihood: 'high' | 'medium' | 'low';
    impact: 'high' | 'medium' | 'low';
    trend: 'increasing' | 'stable' | 'decreasing';
    mitigation_status: 'planned' | 'in_progress' | 'implemented';
  }>;

  @Column({ name: 'opportunities', type: 'jsonb', default: [] })
  opportunities: Array<{
    opportunity_id: string;
    title: string;
    description: string;
    estimated_value: number;
    confidence: number;
    timeline: string;
    required_investment?: number;
  }>;

  @Column({ name: 'strategic_initiatives', type: 'jsonb', default: [] })
  strategic_initiatives: Array<{
    initiative_id: string;
    name: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'on_hold';
    progress_pct: number;
    health: 'green' | 'yellow' | 'red';
    owner: string;
    next_milestone: string;
    milestone_date: Date;
  }>;

  @Column({ name: 'financial_snapshot', type: 'jsonb', nullable: true })
  financial_snapshot: Record<string, any>;

  @Column({ name: 'operational_snapshot', type: 'jsonb', nullable: true })
  operational_snapshot: Record<string, any>;

  @Column({ name: 'market_intelligence', type: 'jsonb', nullable: true })
  market_intelligence: Record<string, any>;

  @Column({ name: 'competitive_landscape', type: 'jsonb', nullable: true })
  competitive_landscape: Record<string, any>;

  @Column({ name: 'regulatory_updates', type: 'jsonb', default: [] })
  regulatory_updates: Array<{
    regulation: string;
    impact: 'high' | 'medium' | 'low';
    deadline: Date;
    status: 'compliant' | 'in_progress' | 'at_risk';
  }>;

  @Column({ name: 'technology_landscape', type: 'jsonb', nullable: true })
  technology_landscape: Record<string, any>;

  @Column({ name: 'talent_insights', type: 'jsonb', nullable: true })
  talent_insights: Record<string, any>;

  @Column({ name: 'sustainability_metrics', type: 'jsonb', nullable: true })
  sustainability_metrics: Record<string, any>;

  @Column({ name: 'appendices', type: 'jsonb', default: [] })
  appendices: Array<{
    title: string;
    content: string;
    type: 'chart' | 'table' | 'text' | 'link';
  }>;

  @Column({ name: 'prepared_by', nullable: true })
  prepared_by: string;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewed_by: string;

  @Column({ name: 'approved_by', nullable: true })
  approved_by: string;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approved_at: Date;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  published_at: Date;

  @Column({ name: 'distribution_list', type: 'jsonb', default: [] })
  distribution_list: string[];

  @Column({ name: 'read_receipts', type: 'jsonb', default: [] })
  read_receipts: Array<{ user_id: string; read_at: Date }>;

  @Column({ name: 'feedback', type: 'jsonb', default: [] })
  feedback: Array<{ user_id: string; rating: number; comments: string; submitted_at: Date }>;

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}