import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SupplyChainNode } from './supply-chain-node.entity';

@Entity('supply_chain_visualizations')
@Index(['organizationId', 'type'])
export class SupplyChainVisualization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  nodeId: string;

  @ManyToOne(() => SupplyChainNode)
  @JoinColumn({ name: 'nodeId' })
  node: SupplyChainNode;

  @Column()
  @Index()
  visualizationId: string;

  @Column()
  type: string;

  @Column()
  name: string;

  @Column({ type: 'jsonb' })
  layoutConfig: {
    x: number;
    y: number;
    width?: number;
    height?: number;
    position?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  visualStyle: {
    fillColor?: string;
    strokeColor?: string;
    icon?: string;
    size?: string;
    shape?: string;
    opacity?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  filters: Record<string, any>;

  @Column({ default: 0 })
  version: number;

  @Column({ default: true })
  isDefault: boolean;

  @Column({ nullable: true })
  createdAt: Date;

  @Column({ nullable: true })
  updatedAt: Date;

  @Column({ nullable: true })
  createdById: string;
}