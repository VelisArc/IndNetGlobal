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
import { User } from '../../iam/entities/user.entity';

export enum SignalSourceModule {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  FINANCE = 'finance',
  SUPPLY_CHAIN = 'supply_chain',
  QUALITY = 'quality',
  RISK = 'risk',
  SUPPLIER = 'supplier',
  LOGISTICS = 'logistics',
  PRODUCTION = 'production',
  SALES = 'sales',
  CRM = 'crm',
  COMPLIANCE = 'compliance',
  ESG = 'esg',
  WAREHOUSE = 'warehouse',
  TRANSPORT = 'transport',
  CUSTOMS = 'customs',
  TREASURY = 'treasury',
  CONTRACTS = 'contracts',
  WORKFORCE = 'workforce',
  MAINTENANCE = 'maintenance',
  FLEET = 'fleet',
  ASSET = 'asset',
  PROJECT = 'project',
  MARKETING = 'marketing',
  CUSTOMER_SUCCESS = 'customer_success',
  AI_INTELLIGENCE = 'ai_intelligence',
  ANALYTICS = 'analytics',
  AUTOMATION = 'automation',
  INTEGRATION = 'integration',
  WEBHOOK = 'webhook',
  EVENT_STORE = 'event_store',
  AUDIT = 'audit',
  SECURITY = 'security',
  NOTIFICATION = 'notification',
  DOCUMENT = 'document',
  CHAT = 'chat',
  IOT = 'iot',
  BLOCKCHAIN = 'blockchain',
}

export enum SignalType {
  // Procurement signals
  PURCHASE_ORDER_CREATED = 'purchase_order_created',
  PURCHASE_ORDER_APPROVED = 'purchase_order_approved',
  PURCHASE_ORDER_REJECTED = 'purchase_order_rejected',
  PO_CHANGE_ORDER = 'po_change_order',
  REQUISITION_SUBMITTED = 'requisition_submitted',
  QUOTE_RECEIVED = 'quote_received',
  RFX_LAUNCHED = 'rfx_launched',
  RFX_AWARDED = 'rfx_awarded',
  CONTRACT_SIGNED = 'contract_signed',
  CONTRACT_EXPIRING = 'contract_expiring',
  RATE_CONTRACT_BREACH = 'rate_contract_breach',
  SPEND_THRESHOLD_EXCEEDED = 'spend_threshold_exceeded',
  BUDGET_UTILIZATION_HIGH = 'budget_utilization_high',
  SUPPLIER_ONBOARDED = 'supplier_onboarded',
  SUPPLIER_OFFBOARDED = 'supplier_offboarded',

  // Inventory signals
  STOCK_LOW = 'stock_low',
  STOCK_OUT = 'stock_out',
  STOCK_EXCESS = 'stock_excess',
  REORDER_POINT_BREACHED = 'reorder_point_breached',
  INVENTORY_AGING_HIGH = 'inventory_aging_high',
  LOT_EXPIRING = 'lot_expiring',
  LOT_EXPIRED = 'lot_expired',
  RECEIPT_RECEIVED = 'receipt_received',
  RECEIPT_QUALITY_ISSUE = 'receipt_quality_issue',
  TRANSFER_INITIATED = 'transfer_initiated',
  TRANSFER_COMPLETED = 'transfer_completed',
  CYCLE_COUNT_VARIANCE = 'cycle_count_variance',
  RESERVATION_CONFLICT = 'reservation_conflict',

  // Finance signals
  INVOICE_RECEIVED = 'invoice_received',
  INVOICE_APPROVED = 'invoice_approved',
  INVOICE_REJECTED = 'invoice_rejected',
  INVOICE_OVERDUE = 'invoice_overdue',
  PAYMENT_MADE = 'payment_made',
  PAYMENT_FAILED = 'payment_failed',
  CREDIT_LIMIT_BREACHED = 'credit_limit_breached',
  CASH_FLOW_NEGATIVE = 'cash_flow_negative',
  FX_EXPOSURE_HIGH = 'fx_exposure_high',
  TAX_LIABILITY_HIGH = 'tax_liability_high',
  REVENUE_RECOGNITION_ISSUE = 'revenue_recognition_issue',
  INTERCOMPANY_IMBALANCE = 'intercompany_imbalance',
  CONSOLIDATION_DISCREPANCY = 'consolidation_discrepancy',

  // Supply Chain signals
  SHIPMENT_DELAYED = 'shipment_delayed',
  SHIPMENT_LOST = 'shipment_lost',
  CUSTOMS_HOLD = 'customs_hold',
  SUPPLIER_LEAD_TIME_INCREASE = 'supplier_lead_time_increase',
  DEMAND_FORECAST_DEVIATION = 'demand_forecast_deviation',
  STOCKOUT_RISK_HIGH = 'stockout_risk_high',
  BULLWHIP_EFFECT_DETECTED = 'bullwhip_effect_detected',
  TIER_N_VISIBILITY_GAP = 'tier_n_visibility_gap',
  SINGLE_SOURCE_RISK = 'single_source_risk',
  GEOPOLITICAL_RISK = 'geopolitical_risk',

  // Quality signals
  NCR_OPENED = 'ncr_opened',
  NCR_ESCALATED = 'ncr_escalated',
  CAPA_OVERDUE = 'capa_overdue',
  INSPECTION_FAILED = 'inspection_failed',
  SPC_VIOLATION = 'spc_violation',
  PROCESS_CAPABILITY_LOW = 'process_capability_low',
  GAUGE_RR_UNACCEPTABLE = 'gauge_rr_unacceptable',
  SUPPLIER_QUALITY_DECLINING = 'supplier_quality_declining',
  RECALL_INITIATED = 'recall_initiated',
  COMPLIANCE_VIOLATION = 'compliance_violation',

  // Risk signals
  SUPPLIER_RISK_SCORE_INCREASED = 'supplier_risk_score_increased',
  FINANCIAL_HEALTH_DECLINING = 'financial_health_declining',
  CONCENTRATION_RISK_HIGH = 'concentration_risk_high',
  CYBERSECURITY_INCIDENT = 'cybersecurity_incident',
  REGULATORY_CHANGE = 'regulatory_change',
  FORCE_MAJEURE_EVENT = 'force_majeure_event',
  BUSINESS_CONTINUITY_RISK = 'business_continuity_risk',
  THIRD_PARTY_RISK = 'third_party_risk',

  // ESG signals
  CARBON_EMISSIONS_EXCEEDED = 'carbon_emissions_exceeded',
  SUSTAINABILITY_TARGET_MISSED = 'sustainability_target_missed',
  ETHICAL_SOURCING_VIOLATION = 'ethical_sourcing_violation',
  DIVERSITY_TARGET_MISSED = 'diversity_target_missed',

  // Production signals
  PRODUCTION_DELAY = 'production_delay',
  OEE_BELOW_TARGET = 'oee_below_target',
  MAINTENANCE_OVERDUE = 'maintenance_overdue',
  EQUIPMENT_FAILURE = 'equipment_failure',
  WORK_ORDER_DELAYED = 'work_order_delayed',
  YIELD_BELOW_TARGET = 'yield_below_target',
  SCRAP_RATE_HIGH = 'scrap_rate_high',

  // Sales/CRM signals
  DEAL_STALLED = 'deal_stalled',
  PIPELINE_AT_RISK = 'pipeline_at_risk',
  CHURN_RISK_HIGH = 'churn_risk_high',
  CUSTOMER_HEALTH_DECLINING = 'customer_health_declining',
  UPSELL_OPPORTUNITY = 'upsell_opportunity',
  RENEWAL_AT_RISK = 'renewal_at_risk',

  // AI/Analytics signals
  ANOMALY_DETECTED = 'anomaly_detected',
  PREDICTION_CONFIDENCE_LOW = 'prediction_confidence_low',
  MODEL_DRIFT_DETECTED = 'model_drift_detected',
  RECOMMENDATION_GENERATED = 'recommendation_generated',
  PATTERN_DETECTED = 'pattern_detected',
  CORRELATION_FOUND = 'correlation_found',

  // Automation/Integration signals
  WORKFLOW_FAILED = 'workflow_failed',
  WORKFLOW_STUCK = 'workflow_stuck',
  INTEGRATION_SYNC_FAILED = 'integration_sync_failed',
  WEBHOOK_DELIVERY_FAILED = 'webhook_delivery_failed',
  DATA_QUALITY_ISSUE = 'data_quality_issue',
  SCHEMA_DRIFT_DETECTED = 'schema_drift_detected',

  // Security/Compliance signals
  ACCESS_ANOMALY = 'access_anomaly',
  DATA_BREACH_ATTEMPT = 'data_breach_attempt',
  POLICY_VIOLATION = 'policy_violation',
  AUDIT_FINDING = 'audit_finding',
  VULNERABILITY_DETECTED = 'vulnerability_detected',
}

export enum SignalSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum SignalStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  ESCALATED = 'escalated',
}

@Entity('cross_module_signals')
@Index(['organizationId', 'sourceModule', 'createdAt'])
@Index(['organizationId', 'signalType', 'createdAt'])
@Index(['organizationId', 'severity', 'status', 'createdAt'])
@Index(['organizationId', 'correlationId'])
@Index(['entityType', 'entityId'])
@Index(['createdAt'])
export class CrossModuleSignal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'enum', enum: SignalSourceModule })
  sourceModule: SignalSourceModule;

  @Column({ type: 'enum', enum: SignalType })
  signalType: SignalType;

  @Column({ type: 'enum', enum: SignalSeverity })
  severity: SignalSeverity;

  @Column({ type: 'enum', enum: SignalStatus, default: SignalStatus.ACTIVE })
  status: SignalStatus;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  entityType: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  entityId: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  correlationId: string;

  @Column({ type: 'jsonb', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'uuid', nullable: true })
  @Index()
  triggeredByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'triggered_by_user_id' })
  triggeredByUser: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedByUserId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by_user_id' })
  acknowledgedByUser: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'int', default: 0 })
  escalationCount: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastEscalatedAt: Date;

  @Column({ type: 'boolean', default: false })
  isCorrelated: boolean;

  @Column({ type: 'uuid', nullable: true })
  correlatedSignalId: string;

  @Column({ type: 'jsonb', nullable: true })
  correlationMetadata: Record<string, any>;

  @Column({ type: 'float', nullable: true })
  confidenceScore: number;

  @Column({ type: 'boolean', default: false })
  isAutomated: boolean;

  @Column({ type: 'varchar', length: 100, nullable: true })
  automationRuleId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}