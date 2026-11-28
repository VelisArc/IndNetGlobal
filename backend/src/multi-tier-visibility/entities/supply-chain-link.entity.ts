import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SupplyChainNodeEntity } from './supply-chain-node.entity';

export enum LinkType {
  DIRECT_SUPPLY = 'direct_supply',
  CONTRACT_MANUFACTURING = 'contract_manufacturing',
  LOGISTICS = 'logistics',
  FINANCIAL = 'financial',
  INFORMATION = 'information',
  SERVICE = 'service',
  JOINT_VENTURE = 'joint_venture',
  LICENSING = 'licensing',
  OUTSOURCING = 'outsourcing',
}

export enum LinkStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  NEGOTIATING = 'negotiating',
  PROBATION = 'probation',
  TERMINATED = 'terminated',
  EXPIRED = 'expired',
}

export interface LinkProducts {
  products: Array<{
    productId: string;
    productName: string;
    category: string;
    annualVolume: number;
    unit: string;
    unitPrice?: number;
    currency?: string;
    revenueShare: number;
    isCritical: boolean;
    substituteProducts: string[];
  }>;
  totalAnnualValue: number;
  currency: string;
}

export interface LinkLogistics {
  transportModes: Array<'truck' | 'rail' | 'sea' | 'air' | 'pipeline' | 'intermodal'>;
  incoterms: string;
  leadTime: {
    min: number;
    avg: number;
    max: number;
    unit: 'days' | 'weeks';
  };
  shippingFrequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'on_demand';
  consolidationPoints: string[];
  customsRegime?: string;
}

export interface LinkQuality {
  inspectionRequired: boolean;
  inspectionType: 'none' | 'source' | 'destination' | 'both' | 'third_party';
  acceptanceCriteria: string[];
  defectRate: number;
  returnRate: number;
  warrantyTerms?: string;
}

export interface LinkRisk {
  riskScore: number;
  riskFactors: Array<{
    factor: string;
    probability: number;
    impact: number;
    mitigation: string;
  }>;
  businessContinuityPlan: boolean;
  alternativeSources: string[];
  singlePointOfFailure: boolean;
}

export interface LinkCompliance {
  contracts: Array<{
    contractId: string;
    type: string;
    startDate: string;
    endDate: string;
    status: 'active' | 'expired' | 'renewing';
  }>;
  certifications: string[];
  regulatoryRequirements: string[];
  auditFrequency: 'none' | 'annual' | 'biannual' | 'quarterly' | 'monthly';
  lastAuditDate?: string;
  auditScore?: number;
}

@Entity('supply_chain_links')
@Index(['organizationId', 'status'])
@Index(['sourceNodeId', 'targetNodeId'], { unique: true })
@Index(['sourceNodeId', 'linkType'])
@Index(['targetNodeId', 'linkType'])
export class SupplyChainLinkEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'source_node_id' })
  sourceNodeId: string;

  @Column({ name: 'target_node_id' })
  targetNodeId: string;

  @Column({ type: 'enum', enum: LinkType })
  linkType: LinkType;

  @Column({ type: 'enum', enum: LinkStatus, default: LinkStatus.ACTIVE })
  status: LinkStatus;

  @Column({ name: 'tier_from', nullable: true })
  tierFrom: string;

  @Column({ name: 'tier_to', nullable: true })
  tierTo: string;

  @Column({ type: 'jsonb', nullable: true })
  products: LinkProducts;

  @Column({ type: 'jsonb', nullable: true })
  logistics: LinkLogistics;

  @Column({ type: 'jsonb', nullable: true })
  quality: LinkQuality;

  @Column({ type: 'jsonb', nullable: true })
  risk: LinkRisk;

  @Column({ type: 'jsonb', nullable: true })
  compliance: LinkCompliance;

  @Column({ name: 'visibility_level', default: 'none' })
  visibilityLevel: 'none' | 'basic' | 'detailed' | 'real_time';

  @Column({ name: 'data_sharing_agreement', default: false })
  dataSharingAgreement: boolean;

  @Column({ name: 'real_time_tracking', default: false })
  realTimeTracking: boolean;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @Column({ name: 'activated_at', type: 'timestamptz', nullable: true })
  activatedAt: Date;

  @Column({ name: 'terminated_at', type: 'timestamptz', nullable: true })
  terminatedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => SupplyChainNodeEntity, (node) => node.outgoingLinks)
  @JoinColumn({ name: 'source_node_id' })
  sourceNode: SupplyChainNodeEntity;

  @ManyToOne(() => SupplyChainNodeEntity, (node) => node.incomingLinks)
  @JoinColumn({ name: 'target_node_id' })
  targetNode: SupplyChainNodeEntity;
}
