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

export enum SupplyChainNodeType {
  SUPPLIER = 'supplier',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  WAREHOUSE = 'warehouse',
  RETAILER = 'retailer',
  CUSTOMER = 'customer',
  TRANSPORT_HUB = 'transport_hub',
  PORT = 'port',
  CUSTOMS = 'customs',
}

export enum RiskCategory {
  OPERATIONAL = 'operational',
  FINANCIAL = 'financial',
  GEOPOLITICAL = 'geopolitical',
  ENVIRONMENTAL = 'environmental',
  REGULATORY = 'regulatory',
  CYBER = 'cyber',
  REPUTATIONAL = 'reputational',
  STRATEGIC = 'strategic',
}

export enum RiskSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum OptimizationObjective {
  COST_MINIMIZATION = 'cost_minimization',
  TIME_MINIMIZATION = 'time_minimization',
  CARBON_MINIMIZATION = 'carbon_minimization',
  RISK_MINIMIZATION = 'risk_minimization',
  SERVICE_LEVEL_MAXIMIZATION = 'service_level_maximization',
  INVENTORY_OPTIMIZATION = 'inventory_optimization',
  MULTI_OBJECTIVE = 'multi_objective',
}

export enum ShipmentStatus {
  PLANNED = 'planned',
  BOOKED = 'booked',
  IN_TRANSIT = 'in_transit',
  AT_PORT = 'at_port',
  CUSTOMS_CLEARANCE = 'customs_clearance',
  OUT_FOR_DELIVERY = 'out_for_delivery',
  DELIVERED = 'delivered',
  EXCEPTION = 'exception',
  CANCELLED = 'cancelled',
}

export enum VisibilityEventType {
  LOCATION_UPDATE = 'location_update',
  TEMPERATURE_ALERT = 'temperature_alert',
  SHOCK_ALERT = 'shock_alert',
  DELAY = 'delay',
  EXCEPTION = 'exception',
  MILESTONE = 'milestone',
  DOCUMENT_UPDATE = 'document_update',
  STATUS_CHANGE = 'status_change',
}

@Entity('sc_network_nodes')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['parentId'])
export class SCNetworkNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: SupplyChainNodeType,
  })
  type: SupplyChainNodeType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  code: string;

  @Column({ type: 'simple-json', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  address: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  coordinates: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  capacity: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: string[];

  @Column({ type: 'simple-json', nullable: true })
  certifications: string[];

  @Column({ type: 'simple-json', nullable: true })
  operatingHours: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  contactInfo: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  riskProfile: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({
    type: 'simple-enum',
    enum: ['active', 'inactive', 'maintenance', 'decommissioned'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  parentId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'managed_by' })
  managedBy: User;

  @Column({ type: 'uuid', nullable: true })
  managedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => SCNetworkNode, (node) => node.parent)
  children: SCNetworkNode[];

  @ManyToOne(() => SCNetworkNode, { nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: SCNetworkNode;
}

@Entity('sc_network_edges')
@Index(['organizationId'])
@Index(['sourceId', 'targetId'])
@Index(['transportMode'])
export class SCNetworkEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => SCNetworkNode)
  @JoinColumn({ name: 'source_id' })
  source: SCNetworkNode;

  @Column({ type: 'uuid' })
  sourceId: string;

  @ManyToOne(() => SCNetworkNode)
  @JoinColumn({ name: 'target_id' })
  target: SCNetworkNode;

  @Column({ type: 'uuid' })
  targetId: string;

  @Column({ type: 'varchar', length: 50 })
  transportMode: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  distanceKm: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  transitTimeHours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  costPerUnit: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  carbonEmissionKg: number;

  @Column({ type: 'simple-json', nullable: true })
  schedule: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  capacity: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  reliability: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  riskFactors: Record<string, any>[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('sc_shipments')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'trackingNumber'])
@Index(['organizationId', 'createdAt'])
@Index(['sourceId', 'targetId'])
export class SCShipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  trackingNumber: string;

  @Column({ type: 'varchar', length: 255 })
  referenceNumber: string;

  @Column({ type: 'varchar', length: 50 })
  transportMode: string;

  @Column({
    type: 'simple-enum',
    enum: ShipmentStatus,
    default: ShipmentStatus.PLANNED,
  })
  status: ShipmentStatus;

  @ManyToOne(() => SCNetworkNode)
  @JoinColumn({ name: 'source_id' })
  source: SCNetworkNode;

  @Column({ type: 'uuid' })
  sourceId: string;

  @ManyToOne(() => SCNetworkNode)
  @JoinColumn({ name: 'target_id' })
  target: SCNetworkNode;

  @Column({ type: 'uuid' })
  targetId: string;

  @Column({ type: 'simple-json', nullable: true })
  route: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  currentLocation: Record<string, any>;

  @Column({ type: Date, nullable: true })
  plannedDeparture: Date;

  @Column({ type: Date, nullable: true })
  actualDeparture: Date;

  @Column({ type: Date, nullable: true })
  plannedArrival: Date;

  @Column({ type: Date, nullable: true })
  actualArrival: Date;

  @Column({ type: 'simple-json', nullable: true })
  cargo: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  weightKg: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  volumeM3: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  value: number;

  @Column({ type: 'simple-json', nullable: true })
  temperatureRange: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  carrier: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  customsInfo: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  iotDevices: Record<string, any>[];

  @Column({ type: 'text', nullable: true })
  notes: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => SCVisibilityEvent, (event) => event.shipment)
  events: SCVisibilityEvent[];
}

@Entity('sc_visibility_events')
@Index(['shipmentId', 'createdAt'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'createdAt'])
export class SCVisibilityEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => SCShipment)
  @JoinColumn({ name: 'shipment_id' })
  shipment: SCShipment;

  @Column({ type: 'uuid' })
  shipmentId: string;

  @Column({
    type: 'simple-enum',
    enum: VisibilityEventType,
  })
  type: VisibilityEventType;

  @Column({ type: 'simple-json' })
  data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ['info', 'warning', 'critical'],
    default: 'info',
  })
  severity: string;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @Column({ type: Date, nullable: true })
  acknowledgedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('sc_risks')
@Index(['organizationId', 'category'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'status'])
@Index(['entityType', 'entityId'])
export class SCRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: RiskCategory,
  })
  category: RiskCategory;

  @Column({
    type: 'simple-enum',
    enum: RiskSeverity,
  })
  severity: RiskSeverity;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  likelihood: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  impact: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'simple-json', nullable: true })
  triggers: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  indicators: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  mitigationStrategies: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  contingencyPlans: Record<string, any>[];

  @Column({
    type: 'simple-enum',
    enum: ['identified', 'assessed', 'mitigating', 'monitored', 'resolved', 'closed'],
    default: 'identified',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @Column({ type: Date, nullable: true })
  identifiedAt: Date;

  @Column({ type: Date, nullable: true })
  lastAssessedAt: Date;

  @Column({ type: Date, nullable: true })
  nextReviewAt: Date;

  @Column({ type: Date, nullable: true })
  resolvedAt: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => SCRiskAlert, (alert) => alert.risk)
  alerts: SCRiskAlert[];
}

@Entity('sc_risk_alerts')
@Index(['riskId', 'status'])
@Index(['organizationId', 'createdAt'])
export class SCRiskAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => SCRisk)
  @JoinColumn({ name: 'risk_id' })
  risk: SCRisk;

  @Column({ type: 'uuid' })
  riskId: string;

  @Column({ type: 'simple-json' })
  triggerData: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({
    type: 'simple-enum',
    enum: ['triggered', 'acknowledged', 'investigating', 'resolved', 'false_positive'],
    default: 'triggered',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @Column({ type: Date, nullable: true })
  acknowledgedAt: Date;

  @Column({ type: Date, nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('sc_optimization_runs')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'objective'])
export class SCOptimizationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: OptimizationObjective,
  })
  objective: OptimizationObjective;

  @Column({ type: 'simple-json' })
  constraints: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  weights: Record<string, number>;

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  recommendations: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  baselineMetrics: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  optimizedMetrics: Record<string, number>;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  improvementPercentage: number;

  @Column({ type: Date, nullable: true })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('sc_demand_forecasts')
@Index(['organizationId', 'productId'])
@Index(['organizationId', 'forecastDate'])
export class SCDemandForecast {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  productName: string;

  @Column({ type: 'uuid', nullable: true })
  nodeId: string;

  @Column({ type: Date })
  forecastDate: Date;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  predictedDemand: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  lowerBound: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  upperBound: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence: number;

  @Column({ type: 'simple-json', nullable: true })
  factors: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  modelInfo: Record<string, any>;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('sc_inventory_optimization')
@Index(['organizationId', 'productId'])
@Index(['organizationId', 'nodeId'])
export class SCInventoryOptimization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  productId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  productName: string;

  @Column({ type: 'uuid' })
  nodeId: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  currentStock: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  optimalStock: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  reorderPoint: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  safetyStock: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  maxStock: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  eoq: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  serviceLevel: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  holdingCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  stockoutCost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  totalCost: number;

  @Column({ type: 'simple-json', nullable: true })
  recommendations: Record<string, any>[];

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('sc_carbon_footprint')
@Index(['organizationId', 'periodStart'])
@Index(['organizationId', 'scope'])
export class SCCarbonFootprint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: Date })
  periodStart: Date;

  @Column({ type: Date })
  periodEnd: Date;

  @Column({ type: 'varchar', length: 20 })
  scope: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  totalEmissionsKg: number;

  @Column({ type: 'simple-json', nullable: true })
  breakdown: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  byTransportMode: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  byNode: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  reductionInitiatives: Record<string, any>[];

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
