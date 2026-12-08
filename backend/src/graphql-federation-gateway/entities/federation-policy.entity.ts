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
import { FederationGatewayEntity } from './federation-gateway.entity';

export enum PolicyType {
  AUTHORIZATION = 'authorization',
  RATE_LIMITING = 'rate_limiting',
  CACHING = 'caching',
  TRANSFORMATION = 'transformation',
  VALIDATION = 'validation',
  OBSERVABILITY = 'observability',
  SECURITY = 'security',
}

export enum PolicyScope {
  GLOBAL = 'global',
  SUBGRAPH = 'subgraph',
  OPERATION = 'operation',
  FIELD = 'field',
}

export enum PolicyAction {
  ALLOW = 'allow',
  DENY = 'deny',
  THROTTLE = 'throttle',
  CACHE = 'cache',
  TRANSFORM = 'transform',
  LOG = 'log',
  ALERT = 'alert',
}

@Entity('graphql_federation_policies')
@Index(['gatewayId', 'name'], { unique: true })
@Index(['type', 'enabled'])
@Index(['scope'])
export class FederationPolicyEntity {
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
    enum: PolicyType,
  })
  type: PolicyType;

  @Column({
    type: 'enum',
    enum: PolicyScope,
    default: PolicyScope.GLOBAL,
  })
  scope: PolicyScope;

  @Column({ type: 'uuid', nullable: true })
  targetId: string; // Subgraph ID, Operation ID, or Field ID

  @Column({ type: 'jsonb' })
  conditions: {
    // For authorization policies
    roles?: string[];
    permissions?: string[];
    claims?: Record<string, any>;
    // For rate limiting
    maxRequests?: number;
    windowMs?: number;
    keyGenerator?: string; // 'ip', 'user_id', 'api_key', 'custom'
    // For caching
    ttl?: number;
    varyBy?: string[];
    // For validation
    maxDepth?: number;
    maxComplexity?: number;
    allowedOperations?: string[];
  };

  @Column({
    type: 'enum',
    enum: PolicyAction,
    default: PolicyAction.ALLOW,
  })
  action: PolicyAction;

  @Column({ type: 'jsonb', nullable: true })
  actionConfig: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number; // Higher priority policies are evaluated first

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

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