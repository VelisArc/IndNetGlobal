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

export enum OptimizationType {
  ROUTING = 'routing',
  INVENTORY = 'inventory',
  PRODUCTION = 'production',
  DISTRIBUTION = 'distribution',
  DEMAND_SENSING = 'demand_sensing',
  SUPPLY_REBALANCING = 'supply_rebalancing',
  NETWORK_DESIGN = 'network_design',
}

export enum OptimizationStatus {
  DRAFT = 'draft',
  QUEUED = 'queued',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum OptimizationObjective {
  MINIMIZE_COST = 'minimize_cost',
  MINIMIZE_TIME = 'minimize_time',
  MAXIMIZE_SERVICE = 'maximize_service',
  MINIMIZE_CARBON = 'minimize_carbon',
  BALANCED = 'balanced',
}

@Entity('supply_chain_optimizations')
@Index(['organization_id', 'status'])
@Index(['optimization_type'])
@Index(['objective'])
@Index(['created_at'])
export class SupplyChainOptimization {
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

  @Column({ type: 'enum', enum: OptimizationType })
  optimization_type: OptimizationType;

  @Column({ type: 'enum', enum: OptimizationStatus, default: OptimizationStatus.DRAFT })
  status: OptimizationStatus;

  @Column({ type: 'enum', enum: OptimizationObjective, default: OptimizationObjective.BALANCED })
  objective: OptimizationObjective;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'jsonb', default: {} })
  network_model: any;

  @Column({ type: 'jsonb', default: {} })
  demand_forecast: any;

  @Column({ type: 'jsonb', default: {} })
  supply_constraints: any;

  @Column({ type: 'jsonb', default: {} })
  inventory_levels: any;

  @Column({ type: 'jsonb', default: [] })
  transportation_routes: any[];

  @Column({ type: 'jsonb', default: [] })
  facilities: any[];

  @Column({ type: 'jsonb', default: {} })
  parameters: any;

  @Column({ type: 'jsonb', default: {} })
  constraints: any;

  @Column({ type: 'jsonb', nullable: true })
  results: any;

  @Column({ type: 'jsonb', default: [] })
  recommendations: any[];

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  expected_cost_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_cost_savings: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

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

@Entity('optimization_recommendations')
@Index(['organization_id', 'optimization_id'])
@Index(['priority'])
@Index(['created_at'])
export class OptimizationRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  optimization_id: string;

  @Column({ type: 'varchar' })
  recommendation_type: string;

  @Column({ type: 'text' })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  affected_entities: any;

  @Column({ type: 'jsonb', default: {} })
  current_state: any;

  @Column({ type: 'jsonb', default: {} })
  proposed_state: any;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  expected_savings: number;

  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'varchar', default: 'pending' })
  implementation_status: string;

  @Column({ type: 'text', nullable: true })
  implementation_notes: string;

  @Column({ type: 'uuid', nullable: true })
  implemented_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  implemented_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
