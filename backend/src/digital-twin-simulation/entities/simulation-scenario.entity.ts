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

export enum SimulationType {
  MONTE_CARLO = 'monte_carlo',
  DISCRETE_EVENT = 'discrete_event',
  AGENT_BASED = 'agent_based',
  SYSTEM_DYNAMICS = 'system_dynamics',
  WHAT_IF = 'what_if',
  STRESS_TEST = 'stress_test',
  SCENARIO = 'scenario',
}

export enum SimulationStatus {
  DRAFT = 'draft',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum SimulationResultStatus {
  SUCCESS = 'success',
  PARTIAL = 'partial',
  FAILURE = 'failure',
}

@Entity('simulation_scenarios')
@Index(['organization_id', 'status'])
@Index(['simulation_type'])
@Index(['created_at'])
export class SimulationScenario {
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

  @Column({ type: 'enum', enum: SimulationType })
  simulation_type: SimulationType;

  @Column({ type: 'enum', enum: SimulationStatus, default: SimulationStatus.DRAFT })
  status: SimulationStatus;

  @Column({ type: 'jsonb', default: {} })
  model_definition: any;

  @Column({ type: 'jsonb', default: {} })
  input_parameters: any;

  @Column({ type: 'jsonb', default: {} })
  constraints: any;

  @Column({ type: 'jsonb', default: [] })
  variables: any[];

  @Column({ type: 'jsonb', default: {} })
  output_schema: any;

  @Column({ type: 'integer', default: 1000 })
  iterations: number;

  @Column({ type: 'integer', default: 60000 })
  timeout_ms: number;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: {} })
  results: any;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_level: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'integer', default: 0 })
  execution_count: number;

  @Column({ type: 'integer', default: 0 })
  success_count: number;

  @Column({ type: 'integer', default: 0 })
  failure_count: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_executed_at: Date;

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

@Entity('simulation_runs')
@Index(['organization_id', 'scenario_id'])
@Index(['result_status'])
@Index(['started_at'])
export class SimulationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  scenario_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', default: {} })
  input_values: any;

  @Column({ type: 'jsonb', default: {} })
  output_values: any;

  @Column({ type: 'enum', enum: SimulationResultStatus, default: SimulationResultStatus.FAILURE })
  result_status: SimulationResultStatus;

  @Column({ type: 'jsonb', default: {} })
  metrics: any;

  @Column({ type: 'integer', default: 0 })
  iterations_completed: number;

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
