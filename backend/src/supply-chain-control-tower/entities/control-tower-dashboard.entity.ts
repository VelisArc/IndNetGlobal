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

export enum ControlTowerScope {
  ENTERPRISE = 'enterprise',
  DIVISION = 'division',
  REGION = 'region',
  CATEGORY = 'category',
  SUPPLIER = 'supplier',
  FACILITY = 'facility',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

@Entity('control_tower_dashboards')
@Index(['organizationId', 'scope', 'scopeValue'])
@Index(['isDefault'])
export class ControlTowerDashboard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ControlTowerScope,
    default: ControlTowerScope.ENTERPRISE,
  })
  scope: ControlTowerScope;

  @Column({ type: 'uuid', nullable: true })
  scopeValue: string;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'jsonb', default: {} })
  layout: {
    widgets: Array<{
      id: string;
      type: string;
      position: { x: number; y: number; w: number; h: number };
      config: Record<string, any>;
      dataSource: string;
      refreshInterval: number;
    }>;
    gridSettings: { columns: number; rowHeight: number; margin: number[] };
  };

  @Column({ type: 'jsonb', default: {} })
  kpiConfiguration: {
    primaryKPIs: Array<{
      id: string;
      name: string;
      metric: string;
      target: number;
      threshold: { warning: number; critical: number };
      trend: 'up' | 'down' | 'stable';
      weight: number;
      enabled?: boolean;
    }>;
    secondaryKPIs: string[];
    benchmarking: { enabled: boolean; peerGroup: string; frequency: string };
  };

  @Column({ type: 'jsonb', default: {} })
  alertRules: Array<{
    id: string;
    name: string;
    condition: string;
    severity: AlertSeverity;
    channels: string[];
    recipients: string[];
    cooldownMinutes: number;
    enabled: boolean;
  }>;

  @Column({ type: 'jsonb', default: {} })
  dataSources: {
    inventory: boolean;
    procurement: boolean;
    logistics: boolean;
    manufacturing: boolean;
    quality: boolean;
    finance: boolean;
    suppliers: boolean;
    demand: boolean;
    risk: boolean;
    sustainability: boolean;
    customs: boolean;
  };

  @Column({ type: 'jsonb', default: {} })
  integrationEndpoints: Array<{
    name: string;
    type: 'erp' | 'wms' | 'tms' | 'mes' | 'srM' | 'api' | 'edi' | 'iot';
    endpoint: string;
    authConfig: Record<string, any>;
    syncFrequency: string;
    lastSyncAt?: Date;
    status: 'connected' | 'disconnected' | 'error';
  }>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastRefreshedAt: Date;
}

@Entity('control_tower_alerts')
@Index(['organizationId', 'status', 'severity'])
@Index(['dashboardId', 'status'])
@Index(['entityType', 'entityId'])
@Index(['createdAt'])
export class ControlTowerAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  dashboardId: string;

  @ManyToOne(() => ControlTowerDashboard)
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: ControlTowerDashboard;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.WARNING,
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.OPEN,
  })
  status: AlertStatus;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 100 })
  subCategory: string;

  @Column({ length: 100, nullable: true })
  entityType: string;

  @Column({ type: 'uuid', nullable: true })
  entityId: string;

  @Column({ type: 'jsonb', default: {} })
  metrics: {
    currentValue: number;
    threshold: number;
    baseline: number;
    deviation: number;
    unit: string;
  };

  @Column({ type: 'jsonb', default: {} })
  context: {
    impactedEntities: Array<{ type: string; id: string; name: string; impact: string }>;
    rootCauseAnalysis: string;
    correlatedAlerts: string[];
    businessImpact: { financial: number; operational: string; customer: string };
    recommendedActions: Array<{ action: string; priority: number; owner: string; eta: string }>;
  };

  @Column({ type: 'jsonb', default: [] })
  timeline: Array<{
    timestamp: Date;
    event: string;
    actor: string;
    actorType: 'user' | 'system' | 'ai';
    details: Record<string, any>;
  }>;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy: User;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'int', default: 0 })
  escalationLevel: number;

  @Column({ type: 'boolean', default: false })
  isSuppressed: boolean;

  @Column({ type: 'timestamp', nullable: true })
  suppressedUntil: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('control_tower_kpi_snapshots')
@Index(['organizationId', 'dashboardId', 'kpiId', 'timestamp'])
export class ControlTowerKPISnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dashboardId: string;

  @ManyToOne(() => ControlTowerDashboard)
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: ControlTowerDashboard;

  @Column({ length: 100 })
  kpiId: string;

  @Column({ length: 255 })
  kpiName: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  target: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  previousValue: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  changePercent: number;

  @Column({ type: 'jsonb', default: {} })
  dimensions: Record<string, string>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'timestamp' })
  timestamp: Date;
}

@Entity('control_tower_scenarios')
@Index(['organizationId', 'status'])
export class ControlTowerScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  status: 'draft' | 'running' | 'completed' | 'archived';

  @Column({ type: 'jsonb' })
  parameters: {
    timeHorizon: string;
    disruptionType: 'demand_spike' | 'supply_shortage' | 'logistics_disruption' | 'quality_issue' | 'financial_shock' | 'regulatory_change' | 'custom';
    severity: 'low' | 'medium' | 'high' | 'extreme';
    affectedEntities: Array<{ type: string; ids: string[] }>;
    assumptions: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    impactSummary: { financial: number; serviceLevel: number; inventoryDays: number; revenueAtRisk: number };
    kpiImpacts: Array<{ kpiId: string; baseline: number; projected: number; changePercent: number }>;
    mitigationOptions: Array<{ option: string; cost: number; effectiveness: number; implementationTime: string; risks: string[] }>;
    recommendedActions: Array<{ action: string; priority: number; owner: string; cost: number; benefit: number }>;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;
}