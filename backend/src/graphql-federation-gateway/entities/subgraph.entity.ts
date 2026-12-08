import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { FederationGatewayEntity } from './federation-gateway.entity';

export enum SubgraphStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  COMPOSING = 'composing',
}

export enum SubgraphType {
  GRAPHQL = 'graphql',
  REST = 'rest',
  GRPC = 'grpc',
}

@Entity('graphql_federation_subgraphs')
@Index(['gatewayId', 'name'], { unique: true })
@Index(['status'])
@Index(['routingUrl'])
export class SubgraphEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  gatewayId: string;

  @ManyToOne(() => FederationGatewayEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'gatewayId' })
  gateway: FederationGatewayEntity;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SubgraphType,
    default: SubgraphType.GRAPHQL,
  })
  type: SubgraphType;

  @Column({
    type: 'enum',
    enum: SubgraphStatus,
    default: SubgraphStatus.INACTIVE,
  })
  status: SubgraphStatus;

  @Column({ length: 500 })
  routingUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  schema: {
    sdl?: string;
    sdlHash?: string;
    lastIntrospectionAt?: Date;
    introspectionError?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    retryAttempts?: number;
    circuitBreaker?: {
      enabled: boolean;
      threshold: number;
      timeout: number;
    };
    cache?: {
      enabled: boolean;
      ttl?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  healthCheck: {
    enabled: boolean;
    intervalMs: number;
    endpoint?: string;
    expectedStatus?: number;
    lastCheckAt?: Date;
    lastStatus?: 'healthy' | 'unhealthy';
    consecutiveFailures: number;
  };

  @Column({ type: 'jsonb', default: [] })
  capabilities: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}