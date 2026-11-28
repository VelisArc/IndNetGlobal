import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SubgraphStatus {
  ACTIVE = 'active',
  DEGRADED = 'degraded',
  UNHEALTHY = 'unhealthy',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
}

@Entity('gateway_subgraphs')
@Index(['name'], { unique: true })
@Index(['status'])
export class Subgraph {
  @PrimaryColumn('uuid')
  id: string;

  @Column('varchar', { length: 100, unique: true })
  name: string;

  @Column('varchar', { length: 500 })
  url: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  routingUrl: string;

  @Column({ type: 'text', nullable: true })
  schema: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  healthCheckUrl: string;

  @Column('jsonb', { nullable: true })
  headers: Record<string, string>;

  @Column('int', { default: 30000 })
  timeout: number;

  @Column('int', { default: 3 })
  retryAttempts: number;

  @Column('jsonb', { nullable: true })
  circuitBreaker: CircuitBreakerConfig;

  @Column({ type: 'enum', enum: SubgraphStatus, default: SubgraphStatus.ACTIVE })
  status: SubgraphStatus;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  threshold: number;
  timeout: number;
  resetTimeout: number;
}
