import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
  JoinColumn,
} from 'typeorm';
import { SupplyChainNode } from './supply-chain-node.entity';

export enum EdgeType {
  SUPPLY = 'supply',
  MANUFACTURE = 'manufacture',
  DISTRIBUTE = 'distribute',
  SERVICE = 'service',
  LOGISTICS = 'logistics',
  DATA = 'data',
}

export enum EdgeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BLOCKED = 'blocked',
  MAINTENANCE = 'maintenance',
}

@Entity('supply_chain_edges')
@Index(['organizationId', 'status'])
export class SupplyChainEdge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  fromNodeId: string;

  @ManyToOne(() => SupplyChainNode, (node) => node.outgoingEdges)
  @JoinColumn({ name: 'fromNodeId' })
  fromNode: SupplyChainNode;

  @Column({ type: 'uuid' })
  @Index()
  toNodeId: string;

  @ManyToOne(() => SupplyChainNode, (node) => node.incomingEdges)
  @JoinColumn({ name: 'toNodeId' })
  toNode: SupplyChainNode;

  @Column()
  @Index()
  edgeId: string;

  @Column({ type: 'enum', enum: EdgeType })
  edgeType: EdgeType;

  @Column({ type: 'enum', enum: EdgeStatus, default: EdgeStatus.ACTIVE })
  status: EdgeStatus;

  @Column({ nullable: true })
  capacity: number;

  @Column({ nullable: true })
  utilization: number;

  @Column({ nullable: true })
  leadTimeDays: number;

  @Column({ nullable: true })
  cost: number;

  @Column({ nullable: true })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  performanceMetrics: {
    onTimeDeliveryRate?: number;
    qualityScore?: number;
    costVariance?: number;
    leadTimeVariance?: number;
  };

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;

  @Column({ nullable: true })
  updatedById: string;
}