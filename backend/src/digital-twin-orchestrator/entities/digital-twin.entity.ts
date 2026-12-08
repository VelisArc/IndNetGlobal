import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DigitalTwinType {
  ASSET = 'asset',
  PROCESS = 'process',
  SYSTEM = 'system',
  ORGANIZATION = 'organization',
  PRODUCT = 'product',
  SUPPLY_CHAIN = 'supply_chain',
}

export enum DigitalTwinStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum TwinConnectionStatus {
  CONNECTED = 'connected',
  DISCONNECTED = 'disconnected',
  DEGRADED = 'degraded',
  ERROR = 'error',
}

@Entity('digital_twins')
@Index(['organization_id', 'status'])
@Index(['twin_type'])
@Index(['created_at'])
export class DigitalTwin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DigitalTwinType })
  twin_type: DigitalTwinType;

  @Column({ type: 'enum', enum: DigitalTwinStatus, default: DigitalTwinStatus.DRAFT })
  status: DigitalTwinStatus;

  @Column({ type: 'jsonb', default: {} })
  model_schema: any;

  @Column({ type: 'jsonb', default: {} })
  properties: any;

  @Column({ type: 'jsonb', default: {} })
  real_time_state: any;

  @Column({ type: 'jsonb', default: [] })
  telemetry_channels: any[];

  @Column({ type: 'jsonb', default: {} })
  simulation_config: any;

  @Column({ type: 'jsonb', default: [] })
  alerts: any[];

  @Column({ type: 'text', nullable: true })
  physical_entity_id: string;

  @Column({ type: 'text', nullable: true })
  physical_entity_type: string;

  @Column({ type: 'enum', enum: TwinConnectionStatus, default: TwinConnectionStatus.DISCONNECTED })
  connection_status: TwinConnectionStatus;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_heartbeat: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  health_score: number;

  @Column({ type: 'integer', default: 0 })
  simulation_count: number;

  @Column({ type: 'integer', default: 0 })
  alert_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('digital_twin_simulations')
@Index(['organization_id', 'twin_id'])
@Index(['status'])
@Index(['started_at'])
export class DigitalTwinSimulation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  twin_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  parameters: any;

  @Column({ type: 'jsonb', default: {} })
  initial_state: any;

  @Column({ type: 'jsonb', default: {} })
  results: any;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
