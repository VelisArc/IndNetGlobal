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
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

/**
 * Enhanced Supplier Profile with AI-powered intelligence
 */
@Entity('supplier_intelligence_profiles')
@Index(['organization_id', 'supplier_id'], { unique: true })
@Index(['organization_id', 'overall_score'])
@Index(['organization_id', 'risk_tier'])
@Index(['organization_id', 'strategic_tier'])
export class SupplierIntelligenceProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  supplier_id: string; // Reference to supplier profile

  @Column({ type: 'varchar', length: 100, nullable: true })
  parent_supplier_id: string; // For supplier hierarchy

  // Core Intelligence Scores (0-100)
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  overall_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  financial_health_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  operational_excellence_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  quality_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  delivery_reliability_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  innovation_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  esg_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  relationship_strength_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 50 })
  strategic_alignment_score: number;

  // Risk & Tier Classification
  @Column({ type: 'varchar', length: 20, default: 'medium' })
  risk_tier: 'critical' | 'high' | 'medium' | 'low' | 'minimal';

  @Column({ type: 'varchar', length: 20, default: 'standard' })
  strategic_tier: 'strategic' | 'preferred' | 'standard' | 'transactional' | 'phase_out';

  @Column({ type: 'varchar', length: 20, default: 'active' })
  engagement_status: 'active' | 'under_review' | 'probation' | 'suspended' | 'terminated';

  // Financial Intelligence
  @Column({ type: 'simple-json', default: '{}' })
  financial_intelligence: {
    revenue: number;
    revenue_trend: 'growing' | 'stable' | 'declining';
    profit_margin: number;
    debt_to_equity: number;
    credit_rating: string;
    credit_rating_agency: string;
    payment_terms_compliance: number; // %
    financial_stability_score: number;
    bankruptcy_risk_score: number;
    key_financial_ratios: Record<string, number>;
    last_financial_report_date: string;
    audit_opinion: 'clean' | 'qualified' | 'adverse' | 'disclaimer';
  };

  // Operational Intelligence
  @Column({ type: 'simple-json', default: '{}' })
  operational_intelligence: {
    capacity_utilization: number;
    lead_time_days: number;
    lead_time_variability: number;
    on_time_delivery_rate: number;
    perfect_order_rate: number;
    order_accuracy_rate: number;
    flexibility_score: number;
    scalability_score: number;
    technology_maturity: 'low' | 'medium' | 'high' | 'cutting_edge';
    digital_capabilities: string[];
    manufacturing_locations: Array<{ country: string; city: string; capability: string }>;
    business_continuity_plan: boolean;
    disaster_recovery_tested: boolean;
  };

  // Quality Intelligence
  @Column({ type: 'simple-json', default: '{}' })
  quality_intelligence: {
    defect_rate: number;
    ppm: number; // Parts per million
    first_pass_yield: number;
    customer_complaints: number;
    certifications: Array<{ standard: string; certified: boolean; expiry: string; scope: string }>;
    quality_management_system: string;
    audit_scores: Array<{ audit_type: string; score: number; date: string; auditor: string }>;
    corrective_action_effectiveness: number;
    supplier_audit_frequency: string;
  };

  // Innovation & Technology Intelligence
  @Column({ type: 'simple-json', default: '{}' })
  innovation_intelligence: {
    r_and_d_spend_pct: number;
    patents_count: number;
    new_product_introductions: number;
    technology_roadmap_alignment: number;
    co_innovation_projects: Array<{ name: string; status: string; investment: number }>;
    digital_twin_capability: boolean;
    ai_adoption_level: 'none' | 'basic' | 'intermediate' | 'advanced';
    industry_4_readiness: number;
  };

  // ESG Intelligence
  @Column({ type: 'simple-json', default: '{}' })
  esg_intelligence: {
    carbon_footprint_tco2e: number;
    carbon_reduction_target: string;
    renewable_energy_pct: number;
    water_usage: number;
    waste_diversion_rate: number;
    diversity_inclusion_score: number;
    labor_practices_score: number;
    community_engagement_score: number;
    governance_score: number;
    esg_certifications: string[];
    sustainability_report_published: boolean;
    scope_1_2_3_emissions: { scope1: number; scope2: number; scope3: number };
  };

  // Relationship Intelligence
  @Column({ type: 'simple-json', default: '{}' })
  relationship_intelligence: {
    years_relationship: number;
    total_spend: number;
    spend_trend: 'increasing' | 'stable' | 'decreasing';
    contract_coverage_pct: number;
    communication_frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'ad_hoc';
    executive_sponsor: boolean;
    joint_business_planning: boolean;
    information_sharing_level: 'minimal' | 'standard' | 'extended' | 'strategic';
    issue_resolution_time_days: number;
    escalation_paths_defined: boolean;
    mutual_dependencies: string[];
  };

  // Performance Trends (historical)
  @Column({ type: 'simple-json', default: '[]' })
  performance_history: Array<{
    period: string; // YYYY-MM
    overall_score: number;
    financial_score: number;
    operational_score: number;
    quality_score: number;
    delivery_score: number;
    esg_score: number;
    spend: number;
    incidents: number;
  }>;

  // AI-Generated Insights
  @Column({ type: 'simple-json', default: '{}' })
  ai_insights: {
    key_strengths: string[];
    key_risks: string[];
    improvement_opportunities: string[];
    competitive_position: 'leader' | 'challenger' | 'follower' | 'niche';
    recommended_actions: Array<{
      action: string;
      priority: 'immediate' | 'high' | 'medium' | 'low';
      effort: 'low' | 'medium' | 'high';
      impact: 'high' | 'medium' | 'low';
      owner: string;
    }>;
    prediction: {
      next_quarter_score: number;
      risk_trajectory: 'improving' | 'stable' | 'deteriorating';
      churn_probability: number;
    };
    last_ai_analysis: string;
    confidence: number;
  };

  // Benchmarking
  @Column({ type: 'simple-json', default: '{}' })
  benchmarks: {
    industry_percentile: number;
    peer_group_percentile: number;
    best_in_class_gap: number;
    category_leader_gap: number;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  last_updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'last_updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  last_full_assessment: Date;

  @Column({ type: Date, nullable: true })
  next_assessment_due: Date;
}

/**
 * Supplier Performance Scorecard - Periodic assessments
 */
@Entity('supplier_scorecards')
@Index(['organization_id', 'supplier_id', 'period'])
@Index(['organization_id', 'scorecard_type', 'period'])
export class SupplierScorecard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  supplier_id: string;

  @Column({ type: 'varchar', length: 30 })
  period: string; // YYYY-MM or YYYY-QN

  @Column({ type: 'varchar', length: 30 })
  scorecard_type: 'monthly' | 'quarterly' | 'annual' | 'ad_hoc';

  // Category Scores
  @Column({ type: 'simple-json', default: '{}' })
  category_scores: {
    delivery: { score: number; weight: number; trend: string; details: Record<string, any> };
    quality: { score: number; weight: number; trend: string; details: Record<string, any> };
    cost: { score: number; weight: number; trend: string; details: Record<string, any> };
    service: { score: number; weight: number; trend: string; details: Record<string, any> };
    innovation: { score: number; weight: number; trend: string; details: Record<string, any> };
    esg: { score: number; weight: number; trend: string; details: Record<string, any> };
    risk: { score: number; weight: number; trend: string; details: Record<string, any> };
  };

  @Column({ type: 'numeric', precision: 5, scale: 2 })
  overall_weighted_score: number;

  @Column({ type: 'varchar', length: 20 })
  rating: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'D' | 'F';

  // Detailed Metrics
  @Column({ type: 'simple-json', default: '{}' })
  detailed_metrics: Record<string, { value: number; target: number; unit: string; status: 'green' | 'amber' | 'red' }>;

  // Incidents & Issues
  @Column({ type: 'simple-json', default: '[]' })
  incidents: Array<{
    id: string;
    date: string;
    type: string;
    severity: 'critical' | 'major' | 'minor';
    description: string;
    root_cause: string;
    corrective_action: string;
    status: 'open' | 'in_progress' | 'resolved' | 'closed';
    impact_score: number;
  }>;

  // Improvement Actions
  @Column({ type: 'simple-json', default: '[]' })
  improvement_actions: Array<{
    id: string;
    description: string;
    owner: string;
    due_date: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'overdue';
    progress_pct: number;
  }>;

  // Review & Approval
  @Column({ type: 'simple-json', default: '{}' })
  review: {
    reviewed_by: string;
    reviewed_at: string;
    approved: boolean;
    comments: string;
    next_review_date: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Supplier Risk Monitoring - Real-time risk signals
 */
@Entity('supplier_risk_signals')
@Index(['organization_id', 'supplier_id', 'signal_type'])
@Index(['organization_id', 'severity', 'status'])
@Index(['organization_id', 'detected_at'])
export class SupplierRiskSignal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  supplier_id: string;

  @Column({ type: 'varchar', length: 50 })
  signal_type: 'financial' | 'operational' | 'quality' | 'delivery' | 'compliance' | 'esg' | 'geopolitical' | 'cyber' | 'reputational' | 'market';

  @Column({ type: 'varchar', length: 20 })
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  signal_data: {
    source: string;
    metric: string;
    current_value: number;
    threshold: number;
    trend: 'improving' | 'stable' | 'deteriorating';
    historical_context: Array<{ date: string; value: number }>;
    confidence: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  impact_assessment: {
    financial_exposure: number;
    currency: string;
    affected_categories: string[];
    operational_impact: 'none' | 'minimal' | 'moderate' | 'severe';
    recovery_time_estimate_days: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  recommended_actions: Array<{
    action: string;
    priority: 'immediate' | 'urgent' | 'high' | 'medium' | 'low';
    owner_role: string;
    estimated_effort: string;
    success_criteria: string;
  }>;

  @Column({ type: 'varchar', length: 30, default: 'open' })
  status: 'open' | 'acknowledged' | 'investigating' | 'mitigating' | 'resolved' | 'false_positive' | 'superseded';

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: Date })
  detected_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Supplier Market Intelligence - External market data
 */
@Entity('supplier_market_intelligence')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'intelligence_type'])
export class SupplierMarketIntelligence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  supplier_id: string;

  @Column({ type: 'varchar', length: 50 })
  intelligence_type: 'news' | 'financial_report' | 'market_analysis' | 'competitor_intel' | 'regulatory' | 'technology' | 'ma_activity' | 'capacity_change';

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text' })
  summary: string;

  @Column({ type: 'text', nullable: true })
  full_content: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    source: string;
    source_url: string;
    source_credibility: number;
    published_at: string;
    language: string;
    entities_mentioned: string[];
    sentiment: 'positive' | 'negative' | 'neutral';
    relevance_score: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  impact_analysis: {
    potential_impact: 'high' | 'medium' | 'low';
    affected_areas: string[];
    time_horizon: 'immediate' | 'short_term' | 'medium_term' | 'long_term';
    confidence: number;
  };

  @Column({ type: 'varchar', length: 30, default: 'new' })
  status: 'new' | 'reviewed' | 'actioned' | 'dismissed' | 'archived';

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export * from './supplier-profile-intelligence.entity';