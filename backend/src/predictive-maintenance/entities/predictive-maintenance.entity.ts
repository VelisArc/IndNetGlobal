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
import { Asset } from '../../assets/entities/asset.entity';

/**
 * Asset Health Monitoring - Real-time condition monitoring
 */
@Entity('asset_health_monitoring')
@Index(['organization_id', 'asset_id', 'timestamp'])
@Index(['organization_id', 'health_status'])
@Index(['organization_id', 'asset_id', 'parameter_name'])
export class AssetHealthMonitoring {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  asset_id: string;

  @ManyToOne(() => Asset)
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  @Column({ type: 'varchar', length: 100 })
  parameter_name: string; // vibration, temperature, pressure, oil_quality, etc;

  @Column({ type: 'numeric', precision: 10, scale: 4 })
  value: number;

  @Column({ type: 'varchar', length: 20 })
  unit: string; // Hz, C, bar, ppm, etc;

  @Column({ type: 'simple-json', default: '{}' })
  thresholds: {
    warning_low: number;
    warning_high: number;
    critical_low: number;
    critical_high: number;
    normal_range: [number, number];
  };

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  health_status: 'normal' | 'warning' | 'critical' | 'unknown';

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  trend: number; // Rate of change

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    sensor_id: string;
    sensor_location: string;
    reading_type: 'continuous' | 'periodic' | 'event_based';
    quality: 'good' | 'uncertain' | 'bad';
    raw_value: number;
  };

  @Column({ type: Date })
  timestamp: Date;

  @CreateDateColumn()
  created_at: Date;
}

/**
 * Failure Predictions - ML-based failure predictions
 */
@Entity('failure_predictions')
@Index(['organization_id', 'asset_id', 'prediction_date'])
@Index(['organization_id', 'risk_level'])
@Index(['organization_id', 'status'])
export class FailurePrediction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  asset_id: string;

  @ManyToOne(() => Asset)
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  @Column({ type: 'varchar', length: 100 })
  model_id: string;

  @Column({ type: 'varchar', length: 50 })
  failure_mode: string; // bearing_failure, seal_leak, overheating, vibration_excessive, etc;

  @Column({ type: Date })
  prediction_date: Date;

  @Column({ type: Date })
  predicted_failure_date: Date;

  @Column({ type: 'numeric', precision: 5, scale: 2 })
  probability: number; // 0-100

  @Column({ type: 'varchar', length: 20 })
  risk_level: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'numeric', precision: 5, scale: 2 })
  confidence: number; // 0-100

  @Column({ type: 'simple-json', default: '{}' })
  contributing_factors: Array<{
    parameter: string;
    current_value: number;
    threshold: number;
    weight: number;
    trend: 'increasing' | 'decreasing' | 'stable';
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  recommended_actions: Array<{
    action: string;
    priority: 'immediate' | 'urgent' | 'scheduled' | 'monitor';
    description: string;
    estimated_cost: number;
    estimated_downtime_hours: number;
    required_parts: string[];
    required_skills: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  impact_assessment: {
    production_loss_estimate: number;
    safety_risk: 'none' | 'low' | 'medium' | 'high' | 'critical';
    environmental_risk: 'none' | 'low' | 'medium' | 'high' | 'critical';
    quality_impact: 'none' | 'minor' | 'moderate' | 'severe';
    financial_exposure: number;
  };

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: 'active' | 'acknowledged' | 'in_progress' | 'resolved' | 'false_positive' | 'superseded' | 'expired';

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'boolean', default: false })
  work_order_created: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  work_order_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Maintenance Optimization - Optimal maintenance scheduling
 */
@Entity('maintenance_optimization')
@Index(['organization_id', 'asset_id', 'status'])
@Index(['organization_id', 'optimization_type'])
export class MaintenanceOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  asset_id: string;

  @ManyToOne(() => Asset)
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  @Column({ type: 'varchar', length: 30 })
  optimization_type: 'predictive' | 'condition_based' | 'reliability_centered' | 'total_productive' | 'risk_based';

  @Column({ type: 'simple-json', default: '{}' })
  current_strategy: {
    type: 'reactive' | 'preventive' | 'predictive' | 'condition_based';
    frequency_days: number;
    tasks: Array<{ task: string; frequency: string; last_done: string; cost: number }>;
    annual_cost: number;
    annual_downtime_hours: number;
    mtbf: number; // Mean Time Between Failures
    mttr: number; // Mean Time To Repair
  };

  @Column({ type: 'simple-json', default: '{}' })
  optimized_strategy: {
    type: 'predictive' | 'condition_based' | 'reliability_centered';
    tasks: Array<{
      task: string;
      trigger_type: 'time' | 'condition' | 'event';
      trigger_value: any;
      frequency: string;
      estimated_cost: number;
      estimated_duration_hours: number;
      required_skills: string[];
      required_parts: string[];
    }>;
    predicted_annual_cost: number;
    predicted_annual_downtime_hours: number;
    predicted_mtbf: number;
    predicted_mttr: number;
    cost_savings_pct: number;
    downtime_reduction_pct: number;
    reliability_improvement_pct: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  condition_monitoring_plan: {
    parameters: Array<{
      parameter: string;
      sensor_required: boolean;
      sensor_id?: string;
      sampling_frequency: string;
      thresholds: { warning: [number, number]; critical: [number, number] };
      analysis_method: 'threshold' | 'trend' | 'statistical' | 'ml_model';
    }>;
    data_collection: 'manual' | 'automated' | 'hybrid';
    analysis_frequency: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  roi_analysis: {
    implementation_cost: number;
    annual_savings: number;
    payback_period_months: number;
    npv_5_years: number;
    irr: number;
    assumptions: string[];
  };

  @Column({ type: 'varchar', length: 30, default: 'proposed' })
  status: 'proposed' | 'approved' | 'implementing' | 'implemented' | 'rejected' | 'under_review';

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  implemented_at: Date;
}

/**
 * Spare Parts Optimization - Inventory optimization for maintenance
 */
@Entity('spare_parts_optimization')
@Index(['organization_id', 'asset_id', 'part_number'])
@Index(['organization_id', 'criticality'])
@Index(['organization_id', 'stock_status'])
export class SparePartsOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  asset_id: string;

  @ManyToOne(() => Asset)
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  @Column({ type: 'varchar', length: 100 })
  part_number: string;

  @Column({ type: 'varchar', length: 300 })
  part_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  supplier_id: string;

  @Column({ type: 'varchar', length: 20 })
  criticality: 'critical' | 'essential' | 'desirable' | 'non_critical';

  @Column({ type: 'simple-json', default: '{}' })
  failure_data: {
    mtbf_hours: number;
    failure_rate_per_year: number;
    lead_time_days: number;
    lead_time_variability: number;
    shelf_life_years: number;
    obsolescence_risk: 'low' | 'medium' | 'high';
  };

  @Column({ type: 'simple-json', default: '{}' })
  current_inventory: {
    on_hand: number;
    on_order: number;
    reserved: number;
    available: number;
    reorder_point: number;
    max_stock: number;
    unit_cost: number;
    currency: string;
    carrying_cost_pct: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  optimized_inventory: {
    recommended_reorder_point: number;
    recommended_max_stock: number;
    recommended_safety_stock: number;
    eoq: number; // Economic Order Quantity
    order_frequency_days: number;
    stockout_risk_pct: number;
    carrying_cost_reduction_pct: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  demand_forecast: {
    average_monthly_demand: number;
    demand_variability: number;
    seasonality_factor: number;
    trend: 'increasing' | 'decreasing' | 'stable';
    forecast_horizon_months: number;
  };

  @Column({ type: 'varchar', length: 20, default: 'adequate' })
  stock_status: 'adequate' | 'low' | 'critical' | 'excess' | 'obsolete';

  @Column({ type: 'simple-json', default: '[]' })
  recommendations: Array<{
    action: 'increase_stock' | 'decrease_stock' | 'change_supplier' | 'find_alternative' | 'standardize' | 'phase_out';
    priority: 'high' | 'medium' | 'low';
    description: string;
    estimated_impact: number;
  }>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  last_reviewed: Date;
}

/**
 * Maintenance Work Orders - Enhanced with predictive insights
 */
@Entity('predictive_work_orders')
@Index(['organization_id', 'asset_id', 'status'])
@Index(['organization_id', 'priority'])
@Index(['organization_id', 'predicted_failure_id'])
export class PredictiveWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  asset_id: string;

  @ManyToOne(() => Asset)
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  @Column({ type: 'varchar', length: 50 })
  wo_number: string;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 30 })
  work_type: 'predictive' | 'condition_based' | 'preventive' | 'corrective' | 'improvement' | 'inspection';

  @Column({ type: 'varchar', length: 20 })
  priority: 'low' | 'medium' | 'high' | 'urgent' | 'emergency';

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: 'open' | 'planned' | 'scheduled' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled' | 'closed';

  @Column({ type: 'varchar', length: 100, nullable: true })
  predicted_failure_id: string;

  @ManyToOne(() => FailurePrediction)
  @JoinColumn({ name: 'predicted_failure_id' })
  predictedFailure: FailurePrediction;

  @Column({ type: 'simple-json', default: '{}' })
  predictive_insights: {
    failure_probability: number;
    time_to_failure_days: number;
    risk_level: string;
    recommended_window_start: Date;
    recommended_window_end: Date;
  };

  @Column({ type: 'simple-json', default: '{}' })
  tasks: Array<{
    task_id: string;
    description: string;
    estimated_duration_hours: number;
    required_skills: string[];
    required_parts: Array<{ part_number: string; quantity: number; available: boolean }>;
    required_tools: string[];
    safety_requirements: string[];
    procedure_document_id: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    earliest_start: Date;
    latest_start: Date;
    preferred_start: Date;
    estimated_duration_hours: number;
    assigned_technicians: string[];
    required_shutdown: boolean;
    production_window: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  cost_estimate: {
    labor_hours: number;
    labor_cost: number;
    parts_cost: number;
    tools_cost: number;
    downtime_cost: number;
    total_estimated_cost: number;
    currency: string;
  };

  @Column({ type: 'simple-json', default: '{}' })
  actuals: {
    labor_hours: number;
    labor_cost: number;
    parts_cost: number;
    downtime_hours: number;
    downtime_cost: number;
    total_actual_cost: number;
    completed_at: Date;
    performed_by: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;
}

/**
 * Reliability Analysis - Asset reliability metrics
 */
@Entity('asset_reliability_analysis')
@Index(['organization_id', 'asset_id', 'analysis_date'])
export class AssetReliabilityAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  asset_id: string;

  @ManyToOne(() => Asset)
  @JoinColumn({ name: 'asset_id' })
  asset: Asset;

  @Column({ type: Date })
  analysis_date: Date;

  @Column({ type: 'varchar', length: 20 })
  analysis_period: 'monthly' | 'quarterly' | 'annual';

  @Column({ type: 'simple-json', default: '{}' })
  reliability_metrics: {
    mtbf_hours: number;
    mttr_hours: number;
    availability_pct: number;
    reliability_pct: number;
    failure_rate: number;
    total_failures: number;
    total_downtime_hours: number;
    planned_downtime_hours: number;
    unplanned_downtime_hours: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  failure_analysis: {
    by_mode: Record<string, { count: number; mtbf: number; avg_repair_time: number }>;
    by_cause: Record<string, number>;
    by_component: Record<string, number>;
    recurring_failures: Array<{ mode: string; count: number; trend: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  maintenance_performance: {
    pm_compliance_pct: number;
    cm_ratio: number; // Corrective vs Preventive
    wo_completion_rate: number;
    avg_wo_duration_hours: number;
    backlog_hours: number;
    overtime_pct: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  cost_analysis: {
    total_maintenance_cost: number;
    preventive_cost: number;
    corrective_cost: number;
    predictive_cost: number;
    cost_per_operating_hour: number;
    cost_trend: 'increasing' | 'decreasing' | 'stable';
  };

  @Column({ type: 'simple-json', default: '[]' })
  improvement_opportunities: Array<{
    area: string;
    description: string;
    estimated_savings: number;
    implementation_effort: 'low' | 'medium' | 'high';
    priority: 'high' | 'medium' | 'low';
  }>;

  @CreateDateColumn()
  created_at: Date;
}

export * from './predictive-maintenance.entity';

