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

export enum SimulationEngineType {
  PHYSICS_BASED = 'physics_based',
  DATA_DRIVEN = 'data_driven',
  HYBRID = 'hybrid',
  AGENT_BASED = 'agent_based',
  SYSTEM_DYNAMICS = 'system_dynamics',
  DISCRETE_EVENT = 'discrete_event',
}

export enum SimulationEngineStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  MAINTENANCE = 'maintenance',
}

export enum ExecutionMode {
  REAL_TIME = 'real_time',
  BATCH = 'batch',
  STREAMING = 'streaming',
  ON_DEMAND = 'on_demand',
}

@Entity('simulation_engines')
@Index(['organization_id', 'status'])
@Index(['engine_type'])
@Index(['execution_mode'])
@Index(['created_at'])
export class SimulationEngine {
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

  @Column({ type: 'enum', enum: SimulationEngineType })
  engine_type: SimulationEngineType;

  @Column({ type: 'enum', enum: SimulationEngineStatus, default: SimulationEngineStatus.DRAFT })
  status: SimulationEngineStatus;

  @Column({ type: 'enum', enum: ExecutionMode, default: ExecutionMode.ON_DEMAND })
  execution_mode: ExecutionMode;

  @Column({ type: 'jsonb', default: {} })
  engine_config: any;

  @Column({ type: 'jsonb', default: {} })
  resource_requirements: any;

  @Column({ type: 'jsonb', default: {} })
  scaling_config: any;

  @Column({ type: 'jsonb', default: [] })
  supported_model_types: string[];

  @Column({ type: 'jsonb', default: [] })
  integrations: any[];

  @Column({ type: 'integer', default: 0 })
  max_concurrent_simulations: number;

  @Column({ type: 'integer', default: 0 })
  active_simulations: number;

  @Column({ type: 'integer', default: 0 })
  total_simulations_run: number;

  @Column({ type: 'integer', default: 0 })
  successful_simulations: number;

  @Column({ type: 'integer', default: 0 })
  failed_simulations: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_execution_time_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  success_rate: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_health_check: Date;

  @Column({ type: 'text', nullable: true })
  health_status: string;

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

@Entity('simulation_engine_executions')
@Index(['organization_id', 'engine_id'])
@Index(['status'])
@Index(['started_at'])
export class SimulationEngineExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  engine_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', default: {} })
  input_data: any;

  @Column({ type: 'jsonb', default: {} })
  output_data: any;

  @Column({ type: 'jsonb', default: {} })
  metrics: any;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
