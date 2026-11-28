import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum SupplyChainTier {
  TIER_1 = 1,      // Direct suppliers
  TIER_2 = 2,      // Suppliers' suppliers
  TIER_3 = 3,      // Tier 2 suppliers' suppliers
  TIER_N = 4,      // Nth tier
}

export enum NodeType {
  SUPPLIER = 'supplier',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  LOGISTICS_PROVIDER = 'logistics_provider',
  RAW_MATERIAL = 'raw_material',
  SERVICE_PROVIDER = 'service_provider',
  CUSTOMER = 'customer',
  INTERNAL = 'internal',
}

export enum RelationshipType {
  DIRECT_SUPPLY = 'direct_supply',
  SUB_CONTRACT = 'sub_contract',
  DISTRIBUTION = 'distribution',
  LOGISTICS = 'logistics',
  SERVICE = 'service',
  JOINT_VENTURE = 'joint_venture',
  EQUITY_STAKE = 'equity_stake',
  STRATEGIC_PARTNER = 'strategic_partner',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  UNKNOWN = 'unknown',
}

export enum VisibilityLevel {
  NONE = 'none',
  BASIC = 'basic',           // Name, location, tier
  STANDARD = 'standard',     // + capacity, certifications, performance
  DETAILED = 'detailed',     // + financial health, sub-suppliers, risk factors
  FULL = 'full',             // + real-time data, predictive analytics
}

export enum AlertType {
  SUPPLIER_DISRUPTION = 'supplier_disruption',
  CAPACITY_CONSTRAINT = 'capacity_constraint',
  QUALITY_ISSUE = 'quality_issue',
  FINANCIAL_DISTRESS = 'financial_distress',
  COMPLIANCE_VIOLATION = 'compliance_violation',
  GEOPOLITICAL_RISK = 'geopolitical_risk',
  NATURAL_DISASTER = 'natural_disaster',
  CYBER_INCIDENT = 'cyber_incident',
  DEMAND_SPIKE = 'demand_spike',
  INVENTORY_SHORTAGE = 'inventory_shortage',
}

export enum DataSourceType {
  ERP = 'erp',
  SUPPLIER_PORTAL = 'supplier_portal',
  EDI = 'edi',
  API = 'api',
  MANUAL = 'manual',
  IOT = 'iot',
  BLOCKCHAIN = 'blockchain',
  THIRD_PARTY = 'third_party',
  PREDICTIVE = 'predictive',
}

@Entity('mtv_supply_chain_nodes')
@Index(['organization_id', 'tier'])
@Index(['organization_id', 'node_type'])
@Index(['organization_id', 'supplier_id'])
@Index(['parent_node_id', 'organization_id'])
export class SupplyChainNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  @Index()
  code: string;

  @Column({ type: 'enum', enum: NodeType })
  node_type: NodeType;

  @Column({ type: 'enum', enum: SupplyChainTier })
  tier: SupplyChainTier;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_node_id: string;

  @ManyToOne(() => SupplyChainNode, { nullable: true })
  @JoinColumn({ name: 'parent_node_id' })
  parentNode: SupplyChainNode;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    address: string;
    city: string;
    state_province: string;
    country: string;
    postal_code?: string;
    coordinates: { lat: number; lon: number };
    timezone: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  contact: {
    name: string;
    email: string;
    phone: string;
    role: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    products: string[];
    services: string[];
    certifications: string[];
    capacity: {
      unit: string;
      max_capacity: number;
      current_utilization: number;
    }[];
    technologies: string[];
    specializations: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  performance_metrics: {
    on_time_delivery_rate: number;
    defect_rate: number;
    lead_time_days: number;
    quality_score: number;
    responsiveness_score: number;
    cost_competitiveness: number;
    innovation_score: number;
    sustainability_score: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  financial_health: {
    revenue: number;
    profit_margin: number;
    debt_to_equity: number;
    credit_rating: string;
    payment_terms: string;
    insurance_coverage: number;
    last_audit_date: Date;
    risk_score: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  risk_factors: {
    factor: string;
    level: RiskLevel;
    description: string;
    mitigation: string;
    last_assessed: Date;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  compliance: {
    regulations: { name: string; status: string; expiry_date?: Date }[];
    certifications: { name: string; issuer: string; expiry_date?: Date }[];
    audits: { date: Date; auditor: string; result: string; findings: string[] }[];
    esg_score: number;
    carbon_footprint: number;
  };

  @Column({ type: 'enum', enum: VisibilityLevel, default: VisibilityLevel.NONE })
  visibility_level: VisibilityLevel;

  @Column({ type: 'jsonb', nullable: true })
  data_sources: {
    type: DataSourceType;
    system_name: string;
    connection_config: Record<string, any>;
    last_sync: Date;
    sync_frequency: string;
    data_quality_score: number;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  relationships: {
    related_node_id: string;
    relationship_type: RelationshipType;
    strength: number; // 0-1
    volume_share: number; // percentage
    contract_details: Record<string, any>;
    start_date: Date;
    end_date?: Date;
    status: 'active' | 'inactive' | 'pending';
  }[];

  @Column({ type: 'jsonb', nullable: true })
  sub_suppliers: {
    node_id: string;
    tier: SupplyChainTier;
    relationship_type: RelationshipType;
    volume_share: number;
    criticality: 'low' | 'medium' | 'high' | 'critical';
    visibility_level: VisibilityLevel;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  inventory_positions: {
    product_id: string;
    product_code: string;
    on_hand: number;
    on_order: number;
    allocated: number;
    available: number;
    reorder_point: number;
    safety_stock: number;
    last_updated: Date;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  demand_forecast: {
    product_id: string;
    period_start: Date;
    period_end: Date;
    forecasted_demand: number;
    confidence_interval: { low: number; high: number };
    model_version: string;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  alerts: {
    alert_id: string;
    type: AlertType;
    severity: RiskLevel;
    message: string;
    created_at: Date;
    acknowledged: boolean;
    resolved: boolean;
  }[];

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SupplyChainLink, (l) => l.sourceNode)
  outgoingLinks: SupplyChainLink[];

  @OneToMany(() => SupplyChainLink, (l) => l.targetNode)
  incomingLinks: SupplyChainLink[];

  @OneToMany(() => SupplyChainEvent, (e) => e.node)
  events: SupplyChainEvent[];

  get children(): SupplyChainNode[] {
    return this.outgoingLinks?.map(l => l.targetNode) || [];
  }

  get depth(): number {
    return this.tier;
  }
}

@Entity('mtv_supply_chain_links')
@Index(['source_node_id', 'target_node_id'], { unique: true })
@Index(['organization_id', 'relationship_type'])
export class SupplyChainLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  source_node_id: string;

  @ManyToOne(() => SupplyChainNode, (n) => n.outgoingLinks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'source_node_id' })
  sourceNode: SupplyChainNode;

  @Column({ type: 'uuid' })
  @Index()
  target_node_id: string;

  @ManyToOne(() => SupplyChainNode, (n) => n.incomingLinks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_node_id' })
  targetNode: SupplyChainNode;

  @Column({ type: 'enum', enum: RelationshipType })
  relationship_type: RelationshipType;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  volume_share: number; // percentage

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 1 })
  strength: number; // 0-1

  @Column({ type: 'jsonb', nullable: true })
  contract_details: {
    contract_id: string;
    start_date: Date;
    end_date: Date;
    terms: Record<string, any>;
    volume_commitment: number;
    pricing_model: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  logistics: {
    mode: string;
    lead_time_days: number;
    frequency: string;
    incoterms: string;
    shipping_terms: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  quality: {
    inspection_required: boolean;
    inspection_frequency: string;
    accepted_quality_level: number;
    rejection_rate: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  risk: {
    single_point_of_failure: boolean;
    alternative_sources: string[];
    backup_plan: string;
    disruption_probability: number;
    impact_score: number;
  };

  @Column({ type: 'enum', enum: ['active', 'inactive', 'pending', 'terminated'], default: 'active' })
  status: string;

  @Column({ type: 'date', nullable: true })
  start_date: Date;

  @Column({ type: 'date', nullable: true })
  end_date: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mtv_supply_chain_events')
@Index(['node_id', 'event_type', 'timestamp'])
@Index(['organization_id', 'timestamp'])
@Index(['organization_id', 'severity'])
export class SupplyChainEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  node_id: string;

  @ManyToOne(() => SupplyChainNode, (n) => n.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'node_id' })
  node: SupplyChainNode;

  @Column({ type: 'enum', enum: AlertType })
  event_type: AlertType;

  @Column({ type: 'enum', enum: RiskLevel })
  severity: RiskLevel;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  impact: {
    affected_products: string[];
    affected_nodes: string[];
    estimated_delay_days: number;
    estimated_cost_impact: number;
    revenue_at_risk: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  root_cause: {
    category: string;
    description: string;
    contributing_factors: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  recommended_actions: {
    action: string;
    priority: number;
    responsible_party: string;
    due_date: Date;
    status: 'pending' | 'in_progress' | 'completed' | 'deferred';
  }[];

  @Column({ type: 'timestamp' })
  @Index()
  timestamp: Date;

  @Column({ type: 'timestamp', nullable: true })
  detected_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at: Date;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mtv_supply_chain_maps')
@Index(['organization_id', 'status'])
export class SupplyChainMap {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  nodes: {
    node_id: string;
    x: number;
    y: number;
    z?: number;
    label: string;
    color?: string;
    size?: number;
  }[];

  @Column({ type: 'jsonb' })
  links: {
    source_id: string;
    target_id: string;
    label?: string;
    color?: string;
    width?: number;
    style?: 'solid' | 'dashed' | 'dotted';
  }[];

  @Column({ type: 'jsonb', nullable: true })
  view_config: {
    center: { x: number; y: number };
    zoom: number;
    filters: Record<string, any>;
    layers: { name: string; visible: boolean; nodes: string[] }[];
  };

  @Column({ type: 'enum', enum: ['draft', 'published', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mtv_risk_assessments')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'node_id'])
@Index(['organization_id', 'assessment_date'])
export class RiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  node_id: string;

  @ManyToOne(() => SupplyChainNode, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'node_id' })
  node: SupplyChainNode;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['supplier', 'logistics', 'demand', 'geopolitical', 'financial', 'operational', 'compliance', 'cyber', 'environmental', 'comprehensive'], default: 'comprehensive' })
  assessment_type: string;

  @Column({ type: 'enum', enum: ['draft', 'in_progress', 'completed', 'approved', 'rejected'], default: 'draft' })
  status: string;

  @Column({ type: 'jsonb' })
  methodology: {
    framework: string; // ISO 31000, NIST, COSO, custom
    criteria: { name: string; weight: number; scale: string }[];
    scoring_model: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  findings: {
    risk_id: string;
    category: string;
    description: string;
    likelihood: number; // 1-5
    impact: number; // 1-5
    risk_score: number; // likelihood * impact
    risk_level: RiskLevel;
    existing_controls: string[];
    control_effectiveness: number; // 0-1
    residual_risk: number;
    mitigation_plan: string;
    owner: string;
    due_date: Date;
    status: 'open' | 'mitigating' | 'monitoring' | 'closed';
  }[];

  @Column({ type: 'jsonb', nullable: true })
  overall_score: {
    total_risks: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
    average_score: number;
    risk_appetite_alignment: boolean;
  };

  @Column({ type: 'date' })
  @Index()
  assessment_date: Date;

  @Column({ type: 'date', nullable: true })
  next_assessment_date: Date;

  @Column({ type: 'uuid', nullable: true })
  assessor_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assessor_id' })
  assessor: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mtv_scenario_plans')
@Index(['organization_id', 'status'])
export class ScenarioPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['disruption', 'demand_surge', 'supplier_failure', 'logistics_failure', 'regulatory_change', 'geopolitical', 'natural_disaster', 'cyber_attack', 'custom'] })
  scenario_type: string;

  @Column({ type: 'jsonb' })
  assumptions: {
    trigger: string;
    probability: number;
    time_horizon_days: number;
    affected_nodes: string[];
    affected_products: string[];
    impact_parameters: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  simulation_results: {
    total_impact: number;
    affected_revenue: number;
    affected_volume: number;
    max_delay_days: number;
    recovery_time_days: number;
    node_impacts: { node_id: string; impact_score: number; delay_days: number; cost: number }[];
    bottleneck_nodes: string[];
    alternative_paths: { path: string[]; capacity: number; cost: number; lead_time: number }[];
  };

  @Column({ type: 'jsonb', nullable: true })
  mitigation_strategies: {
    strategy_id: string;
    name: string;
    description: string;
    type: 'preventive' | 'detective' | 'corrective' | 'contingency';
    cost: number;
    implementation_time_days: number;
    effectiveness: number; // 0-1
    responsible_party: string;
    dependencies: string[];
    status: 'proposed' | 'approved' | 'implementing' | 'implemented' | 'tested';
  }[];

  @Column({ type: 'enum', enum: ['draft', 'simulated', 'approved', 'active', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('mtv_kpis')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'node_id', 'date'])
export class MultiTierKPI {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  node_id: string;

  @ManyToOne(() => SupplyChainNode, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'node_id' })
  node: SupplyChainNode;

  @Column({ type: 'date' })
  @Index()
  date: Date;

  // Visibility KPIs
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tier_1_visibility: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tier_2_visibility: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tier_3_visibility: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tier_n_visibility: number;

  @Column({ type: 'int', default: 0 })
  total_nodes_mapped: number;

  @Column({ type: 'int', default: 0 })
  nodes_with_real_time_data: number;

  // Risk KPIs
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ type: 'int', default: 0 })
  critical_risk_count: number;

  @Column({ type: 'int', default: 0 })
  high_risk_count: number;

  @Column({ type: 'int', default: 0 })
  active_alerts: number;

  // Performance KPIs
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_on_time_delivery: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_defect_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_lead_time_days: number;

  // Resilience KPIs
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  single_source_dependency: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  alternate_source_coverage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recovery_time_objective_hours: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recovery_point_objective_hours: number;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}