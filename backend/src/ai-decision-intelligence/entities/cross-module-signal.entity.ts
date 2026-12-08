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

export enum SignalSourceModule {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SUPPLIER = 'supplier',
  CONTRACT = 'contract',
  FINANCE = 'finance',
  LOGISTICS = 'logistics',
  PRODUCTION = 'production',
  WORKFORCE = 'workforce',
  QUALITY = 'quality',
  COMPLIANCE = 'compliance',
  RISK = 'risk',
  SUSTAINABILITY = 'sustainability',
  CRM = 'crm',
  SALES = 'sales',
  MARKETING = 'marketing',
  CUSTOMER_SERVICE = 'customer_service',
  PROJECT = 'project',
  ASSET = 'asset',
  MAINTENANCE = 'maintenance',
  WAREHOUSE = 'warehouse',
  TRANSPORT = 'transport',
  CUSTOMS = 'customs',
  TAX = 'tax',
  TREASURY = 'treasury',
  PAYMENT = 'payment',
  BILLING = 'billing',
  COLLECTIONS = 'collections',
  FORECASTING = 'forecasting',
  PLANNING = 'planning',
  SCHEDULING = 'scheduling',
  EXECUTION = 'execution',
  MONITORING = 'monitoring',
  ALERTING = 'alerting',
  REPORTING = 'reporting',
  ANALYTICS = 'analytics',
  AI = 'ai',
  ML = 'ml',
  EXTERNAL = 'external',
  CUSTOM = 'custom',
  STRATEGIC_RECOMMENDATION = 'strategic_recommendation',
}

export enum SignalType {
  METRIC_THRESHOLD_BREACH = 'metric_threshold_breach',
  TREND_CHANGE = 'trend_change',
  ANOMALY_DETECTED = 'anomaly_detected',
  PATTERN_DETECTED = 'pattern_detected',
  CORRELATION_FOUND = 'correlation_found',
  FORECAST_DEVIATION = 'forecast_deviation',
  KPI_CHANGE = 'kpi_change',
  EVENT_OCCURRED = 'event_occurred',
  STATE_CHANGE = 'state_change',
  WORKFLOW_TRIGGER = 'workflow_trigger',
  DECISION_REQUIRED = 'decision_required',
  APPROVAL_NEEDED = 'approval_needed',
  ESCALATION = 'escalation',
  RECOMMENDATION = 'recommendation',
  INSIGHT_GENERATED = 'insight_generated',
  RISK_IDENTIFIED = 'risk_identified',
  OPPORTUNITY_IDENTIFIED = 'opportunity_identified',
  COMPLIANCE_VIOLATION = 'compliance_violation',
  SLA_BREACH = 'sla_breach',
  CAPACITY_CONSTRAINT = 'capacity_constraint',
  DEMAND_SPIKE = 'demand_spike',
  SUPPLY_DISRUPTION = 'supply_disruption',
  PRICE_CHANGE = 'price_change',
  CURRENCY_FLUCTUATION = 'currency_fluctuation',
  REGULATORY_CHANGE = 'regulatory_change',
  MARKET_SHIFT = 'market_shift',
  COMPETITOR_ACTION = 'competitor_action',
  CUSTOMER_BEHAVIOR_CHANGE = 'customer_behavior_change',
  EMPLOYEE_EVENT = 'employee_event',
  EQUIPMENT_FAILURE = 'equipment_failure',
  QUALITY_ISSUE = 'quality_issue',
  SAFETY_INCIDENT = 'safety_incident',
  ENVIRONMENTAL_EVENT = 'environmental_event',
  CUSTOM = 'custom',
}

export enum SignalPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  URGENT = 'urgent',
}

export enum SignalStatus {
  NEW = 'new',
  PROCESSING = 'processing',
  CORRELATED = 'correlated',
  ENRICHED = 'enriched',
  ROUTED = 'routed',
  ACTED_UPON = 'acted_upon',
  DISMISSED = 'dismissed',
  ARCHIVED = 'archived',
}

export interface SignalPayload {
  metricName?: string;
  metricValue?: number;
  previousValue?: number;
  threshold?: number;
  thresholdType?: 'upper' | 'lower' | 'range' | 'rate_of_change';
  entityType?: string;
  entityId?: string;
  entityName?: string;
  dimensions?: Record<string, string>;
  tags?: Record<string, string>;
  context?: Record<string, any>;
  relatedSignals?: string[];
  timeSeries?: Array<{ timestamp: Date; value: number }>;
  forecast?: Array<{ timestamp: Date; value: number; confidence: number }>;
  baseline?: number;
  deviation?: number;
  deviationPercent?: number;
}

export interface SignalCorrelation {
  signalId: string;
  correlationType: 'causal' | 'temporal' | 'spatial' | 'semantic' | 'statistical';
  strength: number;
  confidence: number;
  lagMinutes?: number;
  description: string;
}

export interface SignalEnrichment {
  source: string;
  data: Record<string, any>;
  confidence: number;
  timestamp: Date;
}

export interface SignalRouting {
  targetModule: SignalSourceModule;
  targetEntityType?: string;
  targetEntityId?: string;
  action: 'notify' | 'create_task' | 'trigger_workflow' | 'escalate' | 'create_decision_context' | 'generate_insight' | 'update_dashboard' | 'send_alert' | 'log_only';
  parameters?: Record<string, any>;
  status: 'pending' | 'sent' | 'delivered' | 'failed' | 'acknowledged';
  sentAt?: Date;
  deliveredAt?: Date;
  acknowledgedAt?: Date;
  error?: string;
}

@Entity('ai_cross_module_signals')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'source_module'])
@Index(['organization_id', 'signal_type'])
@Index(['organization_id', 'priority'])
@Index(['organization_id', 'source_entity_type', 'source_entity_id'])
@Index(['organization_id', 'created_at'])
@Index(['correlation_id'])
@Index(['status', 'priority', 'created_at'])
export class CrossModuleSignal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    name: 'source_module',
    type: 'enum',
    enum: SignalSourceModule,
  })
  source_module: SignalSourceModule;

  @Column({ name: 'source_entity_type', length: 100, nullable: true })
  source_entity_type: string;

  @Column({ name: 'source_entity_id', type: 'uuid', nullable: true })
  source_entity_id: string;

  @Column({
    name: 'signal_type',
    type: 'enum',
    enum: SignalType,
  })
  signal_type: SignalType;

  @Column({
    name: 'priority',
    type: 'enum',
    enum: SignalPriority,
    default: SignalPriority.MEDIUM,
  })
  priority: SignalPriority;

  @Column({
    name: 'status',
    type: 'enum',
    enum: SignalStatus,
    default: SignalStatus.NEW,
  })
  status: SignalStatus;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'payload', type: 'jsonb', nullable: true })
  payload: SignalPayload;

  @Column({ name: 'correlations', type: 'jsonb', default: [] })
  correlations: SignalCorrelation[];

  @Column({ name: 'enrichments', type: 'jsonb', default: [] })
  enrichments: SignalEnrichment[];

  @Column({ name: 'routing', type: 'jsonb', default: [] })
  routing: SignalRouting[];

  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlation_id: string;

  @Column({ name: 'parent_signal_id', type: 'uuid', nullable: true })
  parent_signal_id: string;

  @Column({ name: 'tags', type: 'text', array: true, default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true })
  processed_at: Date;

  @Column({ name: 'acted_upon_at', type: 'timestamptz', nullable: true })
  acted_upon_at: Date;

  @Column({ name: 'dismissed_at', type: 'timestamptz', nullable: true })
  dismissed_at: Date;

  @Column({ name: 'dismissed_by', type: 'uuid', nullable: true })
  dismissed_by: string;

  @Column({ name: 'dismissal_reason', type: 'text', nullable: true })
  dismissal_reason: string;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expires_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}