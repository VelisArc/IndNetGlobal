import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  Index,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { SupplyChainEdge } from './supply-chain-edge.entity';
import { SupplyChainEvent } from './supply-chain-event.entity';
import { SupplyChainVisualization } from './supply-chain-visualization.entity';

export enum NodeType {
  SUPPLIER = 'supplier',
  MANUFACTURER = 'manufacturer',
  DISTRIBUTOR = 'distributor',
  WAREHOUSE = 'warehouse',
  RETAILER = 'retailer',
  CONSUMER = 'consumer',
  LOGISTICS = 'logistics',
  SERVICE_PROVIDER = 'service_provider',
}

export enum NodeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  DEGRADED = 'degraded',
  CRITICAL = 'critical',
}

@Entity('supply_chain_nodes')
@Index(['organizationId', 'status'])
export class SupplyChainNode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplierProfileId: string;

  @Column()
  @Index()
  nodeId: string;

  @Column()
  nodeName: string;

  @Column({ type: 'enum', enum: NodeType })
  nodeType: NodeType;

  @Column({ type: 'enum', enum: NodeStatus, default: NodeStatus.ACTIVE })
  status: NodeStatus;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    latitude?: number;
    longitude?: number;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    capacity?: number;
    utilization?: number;
    leadTime?: number;
    qualityScore?: number;
    reliabilityScore?: number;
    carbonFootprint?: number;
  };

  @Column({ nullable: true })
  tierLevel: number;

  @Column({ nullable: true })
  riskLevel: string;

  @Column({ type: 'float', nullable: true })
  riskScore: number;

  @Column({ nullable: true })
  parentNodeId: string;

  @Column({ type: 'jsonb', nullable: true })
  attributes: Record<string, any>;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => SupplyChainEdge, (edge) => edge.fromNode)
  outgoingEdges: SupplyChainEdge[];

  @OneToMany(() => SupplyChainEdge, (edge) => edge.toNode)
  incomingEdges: SupplyChainEdge[];

  @OneToMany(() => SupplyChainEvent, (event) => event.sourceNode)
  events: SupplyChainEvent[];

  @OneToMany(() => SupplyChainVisualization, (viz) => viz.node)
  visualizations: SupplyChainVisualization[];
}