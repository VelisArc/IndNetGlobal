import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_topologies')
@Index(['tenantId', 'isActive'])
@Index(['type', 'isActive'])
export class Topology {
  @PrimaryColumn('uuid')
  topologyId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50 })
  type: string;

  @Column('jsonb')
  structure: any;

  @Column('jsonb', { nullable: true })
  routingRules: any;

  @Column('jsonb', { nullable: true })
  consensusConfig: any;

  @Column('jsonb', { nullable: true })
  communicationProtocol: any;

  @Column('jsonb', { nullable: true })
  failureHandling: any;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isBuiltIn: boolean;

  @Column({ default: 0 })
  usageCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}