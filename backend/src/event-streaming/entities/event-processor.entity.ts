import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { EventSubscription } from './event-subscription.entity';

export enum ProcessorType {
  TRANSFORM = 'transform',
  FILTER = 'filter',
  ENRICH = 'enrich',
  AGGREGATE = 'aggregate',
  ROUTE = 'route',
  ALERT = 'alert',
  CUSTOM = 'custom',
}

export enum ProcessorStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEPLOYING = 'deploying',
}

export enum ProcessorRuntime {
  NODEJS = 'nodejs',
  PYTHON = 'python',
  JAVA = 'java',
  GO = 'go',
  WASM = 'wasm',
  NATIVE = 'native',
}

@Entity('event_processors')
@Index(['organizationId', 'subscriptionId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class EventProcessor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true })
  subscriptionId: string;

  @ManyToOne(() => EventSubscription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subscription_id' })
  subscription: EventSubscription;

  @Column({
    type: 'enum',
    enum: ProcessorType,
  })
  type: ProcessorType;

  @Column({
    type: 'enum',
    enum: ProcessorRuntime,
    default: ProcessorRuntime.NODEJS,
  })
  runtime: ProcessorRuntime;

  @Column({ type: 'text' })
  code: string;

  @Column({ type: 'jsonb', default: {} })
  config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  dependencies: Record<string, string>;

  @Column({
    type: 'enum',
    enum: ProcessorStatus,
    default: ProcessorStatus.INACTIVE,
  })
  status: ProcessorStatus;

  @Column({ default: 1 })
  instances: number;

  @Column({ default: 256 })
  memoryMb: number;

  @Column({ default: 1000 })
  cpuMillicores: number;

  @Column({ default: 30000 })
  timeoutMs: number;

  @Column({ default: 3 })
  maxRetries: number;

  @Column({ type: 'jsonb', default: [] })
  outputTopics: string[];

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  messagesProcessed: number;

  @Column({ type: 'bigint', default: 0 })
  messagesFailed: number;

  @Column({ type: 'bigint', default: 0 })
  totalProcessingTimeMs: number;

  @Column({ nullable: true })
  lastProcessedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  lastError: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}