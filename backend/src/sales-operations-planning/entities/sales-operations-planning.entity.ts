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
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum PlanningHorizon {
  TACTICAL = 'tactical', // 1-18 months
  OPERATIONAL = 'operational', // 1-12 weeks
  STRATEGIC = 'strategic', // 18-60 months
}

export enum PlanType {
  DEMAND = 'demand',
  SUPPLY = 'supply',
  PRODUCTION = 'production',
  INVENTORY = 'inventory',
  FINANCIAL = 'financial',
  INTEGRATED = 'integrated',
}

export enum PlanStatus {
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  ARCHIVED = 'archived',
}

export enum ScenarioType {
  BASE = 'base',
  BEST_CASE = 'best_case',
  WORST_CASE = 'worst_case',
  WHAT_IF = 'what_if',
  STRESS_TEST = 'stress_test',
}

export enum DemandSource {
  HISTORICAL = 'historical',
  FORECAST = 'forecast',
  ORDERS = 'orders',
  PIPELINE = 'pipeline',
  MARKETING = 'marketing',
  MANUAL = 'manual',
}

export enum SupplySource {
  PRODUCTION = 'production',
  PROCUREMENT = 'procurement',
  TRANSFER = 'transfer',
  CONTRACT = 'contract',
  SPOT_BUY = 'spot_buy',
  CONSIGNMENT = 'consignment',
}

export enum ConstraintType {
  CAPACITY = 'capacity',
  MATERIAL = 'material',
  LABOR = 'labor',
  EQUIPMENT = 'equipment',
  STORAGE = 'storage',
  BUDGET = 'budget',
  LEAD_TIME = 'lead_time',
  QUALITY = 'quality',
  REGULATORY = 'regulatory',
  SUSTAINABILITY = 'sustainability',
}

export enum KPICategory {
  DEMAND = 'demand',
  SUPPLY = 'supply',
  INVENTORY = 'inventory',
  FINANCIAL = 'financial',
  SERVICE = 'service',
  SUSTAINABILITY = 'sustainability',
}

export enum MeetingType {
  DEMAND_REVIEW = 'demand_review',
  SUPPLY_REVIEW = 'supply_review',
  PRE_SOP = 'pre_sop',
  EXECUTIVE_SOP = 'executive_sop',
  RECONCILIATION = 'reconciliation',
  SCENARIO_PLANNING = 'scenario_planning',
}

export enum DecisionStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  DEFERRED = 'deferred',
  IMPLEMENTED = 'implemented',
}

@Entity('sop_plans')
@Index(['organization_id', 'name', 'version'], { unique: true })
@Index(['organization_id', 'plan_type', 'status'])
@Index(['organization_id', 'planning_horizon'])
@Index(['organization_id', 'start_period', 'end_period'])
export class SOPPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: PlanType,
  })
  plan_type: PlanType;

  @Column({
    type: 'simple-enum',
    enum: PlanningHorizon,
  })
  planning_horizon: PlanningHorizon;

  @Column()
  start_period: Date; // First period (month/week)

  @Column()
  end_period: Date; // Last period

  @Column({ type: 'varchar', length: 20, default: 'MONTHLY' })
  period_granularity: 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';

  @Column({
    type: 'simple-enum',
    enum: PlanStatus,
    default: PlanStatus.DRAFT,
  })
  status: PlanStatus;

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    product_families?: string[];
    categories?: string[];
    brands?: string[];
    regions?: string[];
    channels?: string[];
    customers?: string[];
    warehouses?: string[];
    suppliers?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  assumptions: Array<{
    id: string;
    category: string;
    description: string;
    value: any;
    source: string;
    confidence: 'high' | 'medium' | 'low';
    owner: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  constraints: Array<{
    id: string;
    type: ConstraintType;
    description: string;
    affected_entities: string[];
    limit_value: number;
    unit: string;
    time_periods: string[];
    severity: 'hard' | 'soft';
    owner: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  kpis: Array<{
    category: KPICategory;
    name: string;
    target: number;
    unit: string;
    formula?: string;
    frequency: 'weekly' | 'monthly' | 'quarterly';
    threshold_green: number;
    threshold_yellow: number;
    threshold_red: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  scenarios: Array<{
    id: string;
    name: string;
    type: ScenarioType;
    description: string;
    assumptions_overrides: Record<string, any>;
    is_active: boolean;
    created_by: string;
    created_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  demand_plan: {
    total_volume: number;
    total_value: number;
    by_period: Array<{
      period: string;
      volume: number;
      value: number;
      by_product_family: Record<string, number>;
      by_region: Record<string, number>;
      by_channel: Record<string, number>;
    }>;
    by_source: Record<DemandSource, number>;
    forecast_accuracy_target: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  supply_plan: {
    total_volume: number;
    total_cost: number;
    by_period: Array<{
      period: string;
      volume: number;
      cost: number;
      by_source: Record<SupplySource, number>;
      by_supplier: Record<string, number>;
      by_warehouse: Record<string, number>;
    }>;
    capacity_utilization: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  inventory_plan: {
    by_period: Array<{
      period: string;
      opening_stock: number;
      receipts: number;
      issues: number;
      closing_stock: number;
      stock_value: number;
      turns: number;
      days_of_supply: number;
    }>;
    safety_stock_policy: Record<string, number>;
    service_level_target: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  financial_plan: {
    revenue: number;
    cogs: number;
    gross_margin: number;
    operating_expenses: number;
    ebitda: number;
    working_capital: number;
    cash_flow: number;
    by_period: Array<{
      period: string;
      revenue: number;
      cogs: number;
      gross_margin: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  gaps: Array<{
    id: string;
    period: string;
    type: 'demand_supply' | 'capacity' | 'inventory' | 'financial';
    description: string;
    impact_volume: number;
    impact_value: number;
    severity: 'low' | 'medium' | 'high' | 'critical';
    proposed_actions: string[];
    owner: string;
    due_date: string;
    status: 'open' | 'in_progress' | 'resolved' | 'accepted';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  decisions: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    options: Array<{
      id: string;
      description: string;
      impact: Record<string, any>;
      cost: number;
      risk: 'low' | 'medium' | 'high';
    }>;
    recommended_option: string;
    status: DecisionStatus;
    decided_by?: string;
    decided_at?: string;
    implementation_plan?: string;
  }>;

  @Column({ nullable: true })
  submitted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  submitted_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'submitted_by_id' })
  submitted_by: User;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ nullable: true })
  published_at: Date;

  @Column({ type: 'uuid', nullable: true })
  published_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'published_by_id' })
  published_by: User;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_demand_data')
@Index(['organization_id', 'plan_id'])
@Index(['organization_id', 'product_id', 'period'])
@Index(['organization_id', 'source', 'period'])
export class SOPDemandData {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ length: 100, nullable: true })
  product_family: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ length: 100, nullable: true })
  channel: string;

  @Column({ length: 100, nullable: true })
  customer_segment: string;

  @Column()
  period: Date; // Start of period

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  volume: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  value: number;

  @Column({
    type: 'simple-enum',
    enum: DemandSource,
  })
  source: DemandSource;

  @Column({ type: 'simple-json', nullable: true })
  breakdown: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  adjustments: Array<{
    reason: string;
    volume_adjustment: number;
    value_adjustment: number;
    made_by: string;
    made_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_supply_data')
@Index(['organization_id', 'plan_id'])
@Index(['organization_id', 'product_id', 'period'])
@Index(['organization_id', 'source', 'period'])
export class SOPSupplyData {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ length: 100, nullable: true })
  warehouse_id: string;

  @Column({ length: 100, nullable: true })
  production_line: string;

  @Column()
  period: Date;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  volume: number;

  @Column({ type: 'decimal', precision: 20, scale: 2 })
  cost: number;

  @Column({
    type: 'simple-enum',
    enum: SupplySource,
  })
  source: SupplySource;

  @Column({ type: 'simple-json', nullable: true })
  capacity_details: {
    available_capacity: number;
    utilized_capacity: number;
    utilization_pct: number;
    constraint_type?: ConstraintType;
    constraint_description?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  lead_time: {
    procurement_days: number;
    production_days: number;
    transit_days: number;
    total_days: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  adjustments: Array<{
    reason: string;
    volume_adjustment: number;
    cost_adjustment: number;
    made_by: string;
    made_at: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_scenarios')
@Index(['organization_id', 'plan_id'])
@Index(['organization_id', 'type'])
export class SOPScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ScenarioType,
  })
  type: ScenarioType;

  @Column({ type: 'simple-json' })
  assumptions_overrides: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  demand_impact: {
    volume_change_pct: number;
    value_change_pct: number;
    by_period: Array<{
      period: string;
      volume: number;
      value: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  supply_impact: {
    volume_change_pct: number;
    cost_change_pct: number;
    capacity_impact: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  inventory_impact: {
    stock_change: number;
    service_level_change: number;
    turns_change: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  financial_impact: {
    revenue_change: number;
    margin_change: number;
    working_capital_change: number;
    cash_flow_change: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  kpis_impact: Record<string, {
    baseline: number;
    scenario: number;
    variance: number;
    variance_pct: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  risks: Array<{
    id: string;
    description: string;
    probability: number;
    impact: 'low' | 'medium' | 'high' | 'critical';
    mitigation: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  opportunities: Array<{
    id: string;
    description: string;
    value: number;
    effort: 'low' | 'medium' | 'high';
    timeline: string;
  }>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_meetings')
@Index(['organization_id', 'plan_id'])
@Index(['organization_id', 'meeting_type', 'scheduled_at'])
@Index(['organization_id', 'status'])
export class SOPMeeting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column({ length: 200 })
  title: string;

  @Column({
    type: 'simple-enum',
    enum: MeetingType,
  })
  meeting_type: MeetingType;

  @Column({ nullable: true })
  scheduled_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  ended_at: Date;

  @Column({ type: 'int', nullable: true })
  duration_minutes: number;

  @Column({ type: 'simple-json' })
  agenda: Array<{
    topic: string;
    presenter: string;
    duration_minutes: number;
    materials?: string[];
    decisions_needed?: string[];
  }>;

  @Column({ type: 'simple-json' })
  attendees: Array<{
    user_id: string;
    name: string;
    role: string;
    required: boolean;
    attended: boolean;
  }>;

  @Column({ type: 'varchar', default: 'scheduled' })
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'rescheduled';

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  action_items: Array<{
    id: string;
    description: string;
    owner: string;
    due_date: string;
    priority: 'low' | 'medium' | 'high' | 'critical';
    status: 'open' | 'in_progress' | 'completed' | 'overdue';
    related_gap_id?: string;
    related_decision_id?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  decisions_made: Array<{
    decision_id: string;
    option_chosen: string;
    rationale: string;
    voted_by: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  materials: Array<{
    name: string;
    type: 'presentation' | 'spreadsheet' | 'report' | 'dashboard' | 'document';
    url: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  organized_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'organized_by_id' })
  organized_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_kpi_tracking')
@Index(['organization_id', 'plan_id', 'period'])
@Index(['organization_id', 'category', 'period'])
export class SOPKPITracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column({ length: 100 })
  kpi_name: string;

  @Column({
    type: 'simple-enum',
    enum: KPICategory,
  })
  category: KPICategory;

  @Column()
  period: Date;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  target: number;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  actual: number;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  variance: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  variance_pct: number;

  @Column({ type: 'varchar', length: 20 })
  status: 'green' | 'yellow' | 'red';

  @Column({ type: 'simple-json', nullable: true })
  drivers: Record<string, {
    value: number;
    contribution: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  root_cause_analysis: string;

  @Column({ type: 'simple-json', nullable: true })
  corrective_actions: Array<{
    action: string;
    owner: string;
    due_date: string;
    status: 'planned' | 'in_progress' | 'completed';
  }>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_reconciliation')
@Index(['organization_id', 'plan_id', 'period'])
@Index(['organization_id', 'reconciliation_type'])
export class SOPReconciliation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column()
  period: Date;

  @Column({ type: 'varchar', length: 50 })
  reconciliation_type: 'demand_vs_supply' | 'financial_vs_operational' | 'top_down_vs_bottom_up' | 'scenario_comparison';

  @Column({ type: 'simple-json' })
  left_side: {
    label: string;
    total_volume: number;
    total_value: number;
    breakdown: Record<string, number>;
  };

  @Column({ type: 'simple-json' })
  right_side: {
    label: string;
    total_volume: number;
    total_value: number;
    breakdown: Record<string, number>;
  };

  @Column({ type: 'simple-json' })
  variance: {
    volume: number;
    volume_pct: number;
    value: number;
    value_pct: number;
    by_dimension: Record<string, { volume: number; value: number }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  explanations: Array<{
    dimension: string;
    reason: string;
    impact_volume: number;
    impact_value: number;
    action_required: boolean;
  }>;

  @Column({ type: 'varchar', default: 'open' })
  status: 'open' | 'investigating' | 'explained' | 'resolved' | 'accepted';

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolved_by_id' })
  resolved_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('sop_execution_tracking')
@Index(['organization_id', 'plan_id', 'period'])
@Index(['organization_id', 'execution_status'])
export class SOPExecutionTracking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  plan_id: string;

  @ManyToOne(() => SOPPlan)
  @JoinColumn({ name: 'plan_id' })
  plan: SOPPlan;

  @Column()
  period: Date;

  @Column({ type: 'simple-json' })
  demand_execution: {
    actual_volume: number;
    actual_value: number;
    forecast_volume: number;
    forecast_value: number;
    forecast_accuracy_pct: number;
    bias: number;
    mad: number; // Mean Absolute Deviation
  };

  @Column({ type: 'simple-json' })
  supply_execution: {
    actual_volume: number;
    actual_cost: number;
    planned_volume: number;
    planned_cost: number;
    volume_adherence_pct: number;
    cost_variance_pct: number;
    on_time_delivery_pct: number;
  };

  @Column({ type: 'simple-json' })
  inventory_execution: {
    actual_closing_stock: number;
    planned_closing_stock: number;
    stock_variance: number;
    service_level_actual: number;
    service_level_target: number;
    turns_actual: number;
    turns_target: number;
  };

  @Column({ type: 'simple-json' })
  financial_execution: {
    actual_revenue: number;
    planned_revenue: number;
    actual_margin: number;
    planned_margin: number;
    revenue_variance_pct: number;
    margin_variance_pct: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  gaps_identified: Array<{
    gap_id: string;
    description: string;
    actual_impact: number;
    root_cause: string;
    corrective_action: string;
  }>;

  @Column({ type: 'varchar', default: 'on_track' })
  execution_status: 'on_track' | 'at_risk' | 'off_track' | 'recovered';

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ nullable: true })
  reviewed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}