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

export enum QuantumOptimizationType {
  ROUTING = 'routing_optimization',
  SCHEDULING = 'schedule_optimization', 
  PORTFOLIO = 'portfolio_optimization',
  RESOURCE_ALLOCATION = 'resource_allocation',
  NETWORK_DESIGN = 'network_design',
  SUPPLY_CHAIN = 'supply_chain_optimization',
  INVENTORY = 'inventory_optimization',
  PRICING = 'pricing_optimization',
}

export enum OptimizationStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('quantum_optimization_jobs')
@Index(['organization_id', 'status'])
@Index(['optimization_type', 'created_at'])
export class QuantumOptimizationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  executed_by: string;

  @Column({ type: 'enum', enum: QuantumOptimizationType })
  optimization_type: QuantumOptimizationType;

  @Column({ type: 'enum', enum: OptimizationStatus })
  status: OptimizationStatus;

  @Column({ type: 'jsonb', nullable: true })
  problem_definition: any;

  @Column({ type: 'jsonb', nullable: true })
  constraints: any;

  @Column({ type: 'jsonb', nullable: true })
  parameters: any;

  @Column({ type: 'jsonb', nullable: true })
  objective_weights: any;

  @Column({ type: 'int', nullable: true })
  max_iterations: number;

  @Column({ type: 'float', nullable: true })
  timeout_seconds: number;

  @Column({ type: 'jsonb', nullable: true })
  solution: any;

  @Column({ type: 'float', nullable: true })
  objective_value: number;

  @Column({ type: 'jsonb', nullable: true })
  metrics: any;

  @Column({ type: 'jsonb', nullable: true })
  convergence_history: any[];

  @Column({ type: 'jsonb', nullable: true })
  sensitivity_analysis: any;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ nullable: true })
  execution_time_ms: number;

  @Column({ nullable: true })
  start_time: Date;

  @Column({ nullable: true })
  end_time: Date;

  @Column({ default: 1 })
  retry_count: number;

  @Column({ default: false })
  results_persisted: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Relations
  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}