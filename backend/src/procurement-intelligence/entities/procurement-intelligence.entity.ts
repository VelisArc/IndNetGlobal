import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum IntelligenceType {
  SPEND_ANALYSIS = 'spend_analysis',
  SUPPLIER_PERFORMANCE = 'supplier_performance',
  DEMAND_FORECASTING = 'demand_forecasting',
  PRICE_OPTIMIZATION = 'price_optimization',
  RISK_ASSESSMENT = 'risk_assessment',
  CONTRACT_ANALYTICS = 'contract_analytics',
  MARKET_INTELLIGENCE = 'market_intelligence',
  SAVINGS_TRACKING = 'savings_tracking',
  CATEGORY_MANAGEMENT = 'category_management',
  TAIL_SPEND_ANALYSIS = 'tail_spend_analysis',
  MAVERICK_SPEND_DETECTION = 'maverick_spend_detection',
  PAYMENT_TERMS_OPTIMIZATION = 'payment_terms_optimization',
  SUPPLIER_CONSOLIDATION = 'supplier_consolidation',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  SUSTAINABILITY_SCORING = 'sustainability_scoring',
  DIVERSITY_SPEND = 'diversity_spend',
  CARBON_FOOTPRINT = 'carbon_footprint',
  COMPLIANCE_MONITORING = 'compliance_monitoring',
  BENCHMARKING = 'benchmarking',
  SCENARIO_PLANNING = 'scenario_planning',
}

export enum InsightStatus {
  DRAFT = 'draft',
  GENERATED = 'generated',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  IMPLEMENTED = 'implemented',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum InsightPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RecommendationType {
  COST_REDUCTION = 'cost_reduction',
  PROCESS_IMPROVEMENT = 'process_improvement',
  RISK_MITIGATION = 'risk_mitigation',
  SUPPLIER_OPTIMIZATION = 'supplier_optimization',
  CONTRACT_RENEGOTIATION = 'contract_renegotiation',
  DEMAND_MANAGEMENT = 'demand_management',
  INVENTORY_REDUCTION = 'inventory_reduction',
  PAYMENT_OPTIMIZATION = 'payment_optimization',
  SUSTAINABILITY = 'sustainability',
  COMPLIANCE = 'compliance',
  INNOVATION = 'innovation',
}

export enum DataSourceType {
  ERP = 'erp',
  PROCUREMENT = 'procurement',
  FINANCE = 'finance',
  CONTRACTS = 'contracts',
  SUPPLIER_PORTAL = 'supplier_portal',
  MARKET_DATA = 'market_data',
  EXTERNAL_API = 'external_api',
  MANUAL = 'manual',
  IoT = 'iot',
  BLOCKCHAIN = 'blockchain',
}

@Entity('procurement_intelligence_insights')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'priority'])
@Index(['organization_id', 'created_by'])
@Index(['organization_id', 'created_at'])
export class ProcurementIntelligenceInsight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'simple-enum', enum: IntelligenceType })
  type: IntelligenceType;

  @Column({ type: 'simple-enum', enum: InsightStatus, default: InsightStatus.DRAFT })
  status: InsightStatus;

  @Column({ type: 'simple-enum', enum: InsightPriority })
  priority: InsightPriority;

  @Column({ type: 'simple-enum', enum: RecommendationType })
  recommendation_type: RecommendationType;

  @Column({ type: 'simple-json', default: '{}' })
  data_sources: DataSourceConfig[];

  @Column({ type: 'simple-json', default: '{}' })
  analysis: AnalysisResult;

  @Column({ type: 'simple-json', default: '{}' })
  recommendation: Recommendation;

  @Column({ type: 'simple-json', default: '{}' })
  impact: ImpactAssessment;

  @Column({ type: 'simple-json', default: '{}' })
  implementation: ImplementationPlan;

  @Column({ type: 'simple-json', default: '{}' })
  validation: ValidationResult;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: InsightMetadata;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: Date, nullable: true })
  implemented_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    approve: string[];
    implement: string[];
    admin: string[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface DataSourceConfig {
  id: string;
  type: DataSourceType;
  name: string;
  connection: string;
  query?: string;
  parameters?: Record<string, any>;
  last_refreshed?: Date;
  refresh_frequency?: string;
  quality_score?: number;
  records_count?: number;
}

export interface AnalysisResult {
  summary: string;
  methodology: string;
  key_findings: KeyFinding[];
  metrics: AnalysisMetric[];
  visualizations: Visualization[];
  assumptions: string[];
  limitations: string[];
  confidence_level: number;
  statistical_significance?: number;
}

export interface KeyFinding {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  evidence: Evidence[];
  affected_entities: AffectedEntity[];
  quantified_impact?: QuantifiedImpact;
}

export interface Evidence {
  type: 'data_point' | 'trend' | 'anomaly' | 'correlation' | 'benchmark' | 'expert_opinion';
  description: string;
  source: string;
  value?: any;
  confidence: number;
}

export interface AffectedEntity {
  type: 'supplier' | 'category' | 'contract' | 'department' | 'location' | 'product' | 'user';
  id: string;
  name: string;
  impact_level: 'low' | 'medium' | 'high';
}

export interface QuantifiedImpact {
  financial: FinancialImpact;
  operational: OperationalImpact;
  risk: RiskImpact;
  sustainability: SustainabilityImpact;
}

export interface FinancialImpact {
  annual_savings?: number;
  one_time_savings?: number;
  cost_avoidance?: number;
  revenue_impact?: number;
  currency: string;
  confidence: number;
  payback_period_months?: number;
  npv?: number;
  irr?: number;
}

export interface OperationalImpact {
  efficiency_gain_percent?: number;
  time_savings_hours?: number;
  error_reduction_percent?: number;
  process_cycle_time_reduction?: number;
  automation_potential?: number;
}

export interface RiskImpact {
  risk_reduction_score?: number;
  suppliers_at_risk_reduced?: number;
  contracts_at_risk_reduced?: number;
  compliance_gaps_closed?: number;
}

export interface SustainabilityImpact {
  carbon_reduction_tons?: number;
  waste_reduction_percent?: number;
  diversity_spend_increase_percent?: number;
  supplier_sustainability_score_improvement?: number;
}

export interface AnalysisMetric {
  name: string;
  value: number;
  unit: string;
  trend?: 'up' | 'down' | 'stable';
  benchmark?: number;
  percentile?: number;
}

export interface Visualization {
  id: string;
  type: 'chart' | 'table' | 'heatmap' | 'network' | 'sankey' | 'treemap' | 'funnel' | 'gauge';
  title: string;
  config: Record<string, any>;
  data: any[];
  insights: string[];
}

export interface Recommendation {
  id: string;
  title: string;
  description: string;
  type: RecommendationType;
  actions: RecommendationAction[];
  prerequisites: string[];
  dependencies: string[];
  alternatives: AlternativeRecommendation[];
  effort_estimate: EffortEstimate;
  timeline: Timeline;
  success_criteria: SuccessCriterion[];
  risks: RecommendationRisk[];
}

export interface RecommendationAction {
  id: string;
  order: number;
  title: string;
  description: string;
  owner_role: string;
  owner_id?: string;
  duration_days: number;
  effort_hours: number;
  cost_estimate?: number;
  deliverables: string[];
  tools_required: string[];
  approval_required: boolean;
}

export interface AlternativeRecommendation {
  id: string;
  title: string;
  description: string;
  pros: string[];
  cons: string[];
  effort_estimate: EffortEstimate;
  impact_comparison: string;
}

export interface EffortEstimate {
  total_hours: number;
  fte_months: number;
  cost_estimate: number;
  currency: string;
  breakdown: EffortBreakdown[];
}

export interface EffortBreakdown {
  phase: string;
  hours: number;
  cost: number;
  resources: string[];
}

export interface Timeline {
  start_date: Date;
  end_date: Date;
  milestones: Milestone[];
  critical_path: string[];
}

export interface Milestone {
  id: string;
  name: string;
  date: Date;
  deliverables: string[];
  dependencies: string[];
  status: 'pending' | 'in_progress' | 'completed' | 'delayed';
}

export interface SuccessCriterion {
  id: string;
  metric: string;
  target: number;
  current: number;
  measurement_method: string;
  frequency: string;
  owner: string;
}

export interface RecommendationRisk {
  id: string;
  description: string;
  probability: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  mitigation: string;
  contingency: string;
}

export interface ImpactAssessment {
  financial: FinancialImpact;
  operational: OperationalImpact;
  risk: RiskImpact;
  sustainability: SustainabilityImpact;
  strategic: StrategicImpact;
  total_score: number;
}

export interface StrategicImpact {
  alignment_score: number;
  strategic_objectives: StrategicObjective[];
  competitive_advantage: string;
  innovation_potential: number;
}

export interface StrategicObjective {
  objective: string;
  alignment: number;
  contribution: string;
}

export interface ImplementationPlan {
  status: 'not_started' | 'planning' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled';
  phases: ImplementationPhase[];
  resources: ImplementationResource[];
  budget: BudgetAllocation;
  governance: GovernanceStructure;
  communication: CommunicationPlan;
  change_management: ChangeManagementPlan;
}

export interface ImplementationPhase {
  id: string;
  name: string;
  description: string;
  start_date: Date;
  end_date: Date;
  status: 'not_started' | 'in_progress' | 'completed' | 'delayed';
  deliverables: string[];
  owner: string;
  budget: number;
  dependencies: string[];
  risks: string[];
}

export interface ImplementationResource {
  id: string;
  type: 'internal' | 'external' | 'technology' | 'budget';
  name: string;
  role: string;
  allocation_percent: number;
  start_date: Date;
  end_date: Date;
  cost: number;
}

export interface BudgetAllocation {
  total: number;
  currency: string;
  breakdown: BudgetItem[];
  approved: boolean;
  approved_by?: string;
  approved_at?: Date;
}

export interface BudgetItem {
  category: string;
  amount: number;
  description: string;
  phase: string;
}

export interface GovernanceStructure {
  sponsor: string;
  steering_committee: string[];
  project_manager: string;
  workstream_leads: { workstream: string; lead: string }[];
  reporting_frequency: string;
  escalation_path: string[];
}

export interface CommunicationPlan {
  stakeholders: Stakeholder[];
  channels: string[];
  frequency: string;
  templates: string[];
}

export interface Stakeholder {
  name: string;
  role: string;
  interest_level: 'high' | 'medium' | 'low';
  influence_level: 'high' | 'medium' | 'low';
  communication_needs: string[];
}

export interface ChangeManagementPlan {
  readiness_assessment: number;
  training_plan: TrainingPlan[];
  resistance_management: ResistanceStrategy[];
  adoption_metrics: AdoptionMetric[];
}

export interface TrainingPlan {
  audience: string;
  topic: string;
  format: string;
  duration_hours: number;
  timeline: string;
  trainer: string;
}

export interface ResistanceStrategy {
  source: string;
  concern: string;
  strategy: string;
  owner: string;
}

export interface AdoptionMetric {
  metric: string;
  target: number;
  current: number;
  measurement_date: Date;
}

export interface ValidationResult {
  status: 'pending' | 'in_progress' | 'validated' | 'rejected';
  validated_by?: string;
  validated_at?: Date;
  validation_method: string;
  test_results: TestResult[];
  peer_reviews: PeerReview[];
  pilot_results?: PilotResult;
}

export interface TestResult {
  test_name: string;
  passed: boolean;
  details: string;
  evidence: string[];
}

export interface PeerReview {
  reviewer: string;
  date: Date;
  rating: number;
  comments: string;
  approval: boolean;
}

export interface PilotResult {
  scope: string;
  duration_days: number;
  participants: number;
  results: Record<string, any>;
  lessons_learned: string[];
  go_no_go: boolean;
}

export interface InsightMetadata {
  version: number;
  generated_by: 'automated' | 'manual' | 'hybrid';
  model_version?: string;
  data_freshness: number;
  related_insights: string[];
  supersedes?: string;
  superseded_by?: string;
  parent_insight?: string;
  child_insights: string[];
  annotations: Annotation[];
  audit_trail: AuditEntry[];
}

export interface Annotation {
  id: string;
  author: string;
  author_id: string;
  text: string;
  created_at: Date;
  updated_at: Date;
  resolved: boolean;
  type: 'comment' | 'question' | 'correction' | 'approval' | 'rejection';
}

export interface AuditEntry {
  id: string;
  action: string;
  user: string;
  user_id: string;
  timestamp: Date;
  changes: Record<string, any>;
  ip_address?: string;
}

export interface ProcurementIntelligenceDashboard {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  layout: DashboardLayout;
  widgets: DashboardWidget[];
  filters: DashboardFilter[];
  refresh_interval: number;
  is_default: boolean;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface DashboardLayout {
  type: 'grid' | 'flex' | 'masonry';
  columns: number;
  row_height: number;
  gap: number;
}

export interface DashboardWidget {
  id: string;
  type: 'kpi' | 'chart' | 'table' | 'heatmap' | 'network' | 'text' | 'alert' | 'trend';
  title: string;
  position: { x: number; y: number; w: number; h: number };
  data_source: WidgetDataSource;
  config: Record<string, any>;
  refresh_interval?: number;
}

export interface WidgetDataSource {
  insight_id?: string;
  type: 'insight' | 'query' | 'api' | 'static';
  config: Record<string, any>;
}

export interface DashboardFilter {
  id: string;
  field: string;
  label: string;
  type: 'select' | 'multiselect' | 'date' | 'daterange' | 'number' | 'text';
  default_value?: any;
  options?: { value: any; label: string }[];
  affects: string[];
}

export interface ProcurementIntelligenceReport {
  id: string;
  organization_id: string;
  name: string;
  description?: string;
  type: 'executive' | 'operational' | 'analytical' | 'compliance' | 'sustainability' | 'custom';
  frequency: 'on_demand' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  format: 'pdf' | 'excel' | 'powerpoint' | 'html' | 'json';
  sections: ReportSection[];
  recipients: ReportRecipient[];
  schedule?: ReportSchedule;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface ReportSection {
  id: string;
  title: string;
  type: 'insights' | 'kpis' | 'trends' | 'recommendations' | 'risk' | 'savings' | 'supplier_performance' | 'category_analysis' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface ReportRecipient {
  user_id?: string;
  email?: string;
  role?: string;
  format: string;
}

export interface ReportSchedule {
  cron_expression: string;
  timezone: string;
  next_run: Date;
  last_run?: Date;
  enabled: boolean;
}

export interface ProcurementIntelligenceAlert {
  id: string;
  organization_id: string;
  insight_id?: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  status: 'active' | 'acknowledged' | 'resolved' | 'dismissed';
  triggered_at: Date;
  acknowledged_at?: Date;
  acknowledged_by?: string;
  resolved_at?: Date;
  resolved_by?: string;
  metadata: Record<string, any>;
}

export interface BenchmarkData {
  id: string;
  category: string;
  metric: string;
  value: number;
  unit: string;
  percentile: number;
  peer_group: string;
  source: string;
  date: Date;
  metadata: Record<string, any>;
}

export interface MarketIntelligence {
  id: string;
  category: string;
  region: string;
  trend: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  price_index: number;
  supply_demand_ratio: number;
  key_drivers: string[];
  forecast: MarketForecast;
  sources: string[];
  confidence: number;
  created_at: Date;
}

export interface MarketForecast {
  short_term: { period: string; trend: string; confidence: number };
  medium_term: { period: string; trend: string; confidence: number };
  long_term: { period: string; trend: string; confidence: number };
}

export interface SupplierIntelligence {
  id: string;
  supplier_id: string;
  organization_id: string;
  performance_score: number;
  risk_score: number;
  financial_health: FinancialHealth;
  operational_metrics: OperationalMetrics;
  compliance_status: ComplianceStatus;
  sustainability_score: number;
  innovation_score: number;
  relationship_strength: number;
  recommendations: SupplierRecommendation[];
  last_updated: Date;
}

export interface FinancialHealth {
  revenue_trend: 'growing' | 'stable' | 'declining';
  profitability: number;
  liquidity_ratio: number;
  debt_to_equity: number;
  credit_rating?: string;
  payment_history_score: number;
}

export interface OperationalMetrics {
  on_time_delivery_rate: number;
  defect_rate: number;
  lead_time_days: number;
  capacity_utilization: number;
  quality_score: number;
  responsiveness_score: number;
}

export interface ComplianceStatus {
  certifications: Certification[];
  audit_score: number;
  violations: number;
  last_audit_date?: Date;
  next_audit_date?: Date;
}

export interface Certification {
  name: string;
  issuer: string;
  issued_date: Date;
  expiry_date: Date;
  status: 'valid' | 'expired' | 'pending';
}

export interface SupplierRecommendation {
  type: 'develop' | 'maintain' | 'phase_out' | 'replace' | 'consolidate' | 'diversify';
  reason: string;
  priority: 'low' | 'medium' | 'high';
  estimated_impact: number;
}

export interface CategoryIntelligence {
  id: string;
  category_id: string;
  organization_id: string;
  total_spend: number;
  supplier_count: number;
  contract_coverage: number;
  maverick_spend: number;
  savings_potential: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  market_trends: MarketTrend[];
  supplier_landscape: SupplierLandscape;
  recommendations: CategoryRecommendation[];
  last_updated: Date;
}

export interface MarketTrend {
  metric: string;
  trend: 'up' | 'down' | 'stable';
  magnitude: number;
  driver: string;
}

export interface SupplierLandscape {
  tier_1_suppliers: number;
  tier_2_suppliers: number;
  tier_3_suppliers: number;
  concentration_ratio: number;
  hhi_index: number;
  geographic_distribution: { country: string; count: number }[];
}

export interface CategoryRecommendation {
  action: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  effort: 'low' | 'medium' | 'high';
  impact: number;
}
