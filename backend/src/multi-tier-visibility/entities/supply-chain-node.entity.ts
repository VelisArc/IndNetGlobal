import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToMany,
  JoinTable,
} from 'typeorm';
import { SupplyChainLinkEntity } from './supply-chain-link.entity';

export enum NodeType {
  SUPPLIER = 'supplier',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  RETAILER = 'retailer',
  CUSTOMER = 'customer',
  LOGISTICS_PROVIDER = 'logistics_provider',
  RAW_MATERIAL = 'raw_material',
  COMPONENT = 'component',
  SUB_ASSEMBLY = 'sub_assembly',
  FINISHED_GOOD = 'finished_good',
  SERVICE_PROVIDER = 'service_provider',
  FINANCIAL_INSTITUTION = 'financial_institution',
  REGULATOR = 'regulator',
}

export enum NodeTier {
  TIER_N = 'tier_n', // Raw materials
  TIER_3 = 'tier_3', // Sub-components
  TIER_2 = 'tier_2', // Components
  TIER_1 = 'tier_1', // Direct suppliers
  TIER_0 = 'tier_0', // Focal company
  TIER_MINUS_1 = 'tier_-1', // Customers
  TIER_MINUS_2 = 'tier_-2', // End consumers
  UNKNOWN = 'unknown',
}

export enum NodeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  QUALIFIED = 'qualified',
  PROBATION = 'probation',
  BLOCKED = 'blocked',
  EXITING = 'exiting',
  NEW = 'new',
}

export enum CriticalityLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  STRATEGIC = 'strategic',
}

export interface NodeLocation {
  country: string;
  region?: string;
  city?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  economicZone?: string;
  portProximity?: number; // km
}

export interface NodeCapabilities {
  certifications: string[];
  standards: string[];
  capacity: {
    current: number;
    maximum: number;
    unit: string;
  };
  leadTimes: {
    standard: number;
    expedited: number;
    unit: 'days' | 'weeks';
  };
  qualityMetrics: {
    defectRate: number;
    onTimeDelivery: number;
    complianceScore: number;
  };
  technologyLevel: 'basic' | 'intermediate' | 'advanced' | 'cutting_edge';
  sustainability: {
    carbonFootprint: number;
    waterUsage: number;
    wasteRecyclingRate: number;
    renewableEnergyPct: number;
  };
}

export interface NodeFinancials {
  revenue?: number;
  currency?: string;
  creditRating?: string;
  paymentTerms?: string;
  financialHealth: 'strong' | 'stable' | 'watch' | 'distressed';
  insuranceCoverage?: number;
}

export interface NodeRelationships {
  parentCompany?: string;
  subsidiaries: string[];
  jointVentures: string[];
  keyPersonnel: Array<{
    name: string;
    role: string;
    contact: string;
  }>;
}

@Entity('supply_chain_nodes')
@Index(['organizationId', 'tier'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['externalId'], { unique: true })
@Index(['tier', 'criticality'])
export class SupplyChainNodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'external_id', unique: true })
  externalId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: NodeType })
  type: NodeType;

  @Column({ type: 'enum', enum: NodeTier, default: NodeTier.UNKNOWN })
  tier: NodeTier;

  @Column({ type: 'enum', enum: NodeStatus, default: NodeStatus.NEW })
  status: NodeStatus;

  @Column({ type: 'enum', enum: CriticalityLevel, default: CriticalityLevel.MEDIUM })
  criticality: CriticalityLevel;

  @Column({ type: 'jsonb', nullable: true })
  location: NodeLocation;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: NodeCapabilities;

  @Column({ type: 'jsonb', nullable: true })
  financials: NodeFinancials;

  @Column({ type: 'jsonb', nullable: true })
  relationships: NodeRelationships;

  @Column({ name: 'products_supplied', type: 'jsonb', default: [] })
  productsSupplied: Array<{
    productId: string;
    productName: string;
    category: string;
    annualVolume: number;
    unit: string;
    revenueShare: number;
  }>;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ name: 'risk_factors', type: 'jsonb', default: [] })
  riskFactors: Array<{
    factor: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    lastAssessed: string;
  }>;

  @Column({ name: 'esg_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  esgScore: number;

  @Column({ name: 'visibility_level', default: 'none' })
  visibilityLevel: 'none' | 'basic' | 'detailed' | 'real_time';

  @Column({ name: 'data_sources', type: 'jsonb', default: [] })
  dataSources: Array<{
    source: string;
    type: 'api' | 'edi' | 'portal' | 'email' | 'manual' | 'iot' | 'blockchain';
    frequency: 'real_time' | 'hourly' | 'daily' | 'weekly' | 'monthly';
    lastUpdate: string;
    reliability: number;
  }>;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'assessed_at', type: 'timestamptz', nullable: true })
  assessedAt: Date;

  @Column({ name: 'assessed_by', nullable: true })
  assessedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => SupplyChainLinkEntity, (link) => link.sourceNode)
  outgoingLinks: SupplyChainLinkEntity[];

  @OneToMany(() => SupplyChainLinkEntity, (link) => link.targetNode)
  incomingLinks: SupplyChainLinkEntity[];

  @ManyToMany(() => SupplyChainNodeEntity, (node) => node.alternateSources)
  @JoinTable({
    name: 'supply_chain_alternate_sources',
    joinColumn: { name: 'node_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'alternate_id', referencedColumnName: 'id' },
  })
  alternateSources: SupplyChainNodeEntity[];

  @ManyToMany(() => SupplyChainNodeEntity, (node) => node.alternateSources)
  alternateFor: SupplyChainNodeEntity[];
}
