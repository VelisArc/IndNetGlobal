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

export enum OrchestrationPlanType {
  DEMAND_PLANNING = 'demand_planning',
  SUPPLY_PLANNING = 'supply_planning',
  PRODUCTION_PLANNING = 'production_planning',
  DISTRIBUTION_PLANNING = 'distribution_planning',
  INVENTORY_REBALANCING = 'inventory_rebalancing',
  DISRUPTION_RESPONSE = 'disruption_response',
}

export enum OrchestrationPlanStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('supply_chain_orchestration_plans')
@Index(['organization_id', 'status'])
@Index(['plan_type'])
@Index(['created_at'])
export class SupplyChainOrchestrationPlan {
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

  @Column({ type: 'enum', enum: OrchestrationPlanType })
  plan_type: OrchestrationPlanType;

  @Column({ type: 'enum', enum: OrchestrationPlanStatus, default: OrchestrationPlanStatus.DRAFT })
  status: OrchestrationPlanStatus;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'jsonb', default: {} })
  demand_forecast: any;

  @Column({ type: 'jsonb', default: {} })
  supply_constraints: any;

  @Column({ type: 'jsonb', default: {} })
  inventory_levels: any;

  @Column({ type: 'jsonb', default: {} })
  production_capacity: any;

  @Column({ type: 'jsonb', default: [] })
  distribution_routes: any[];

  @Column({ type: 'jsonb', default: [] })
  actions: any[];

  @Column({ type: 'jsonb', default: {} })
  optimization_objectives: any;

  @Column({ type: 'jsonb', default: {} })
  constraints: any;

  @Column({ type: 'integer', default: 0 })
  total_actions: number;

  @Column({ type: 'integer', default: 0 })
  completed_actions: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  expected_cost_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_cost_savings: number;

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

@Entity('orchestration_actions')
@Index(['organization_id', 'plan_id'])
@Index(['status'])
@Index(['action_type'])
export class OrchestrationAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  plan_id: string;

  @Column({ type: 'varchar' })
  action_type: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ExecutionStatus, default: ExecutionStatus.PENDING })
  status: ExecutionStatus;

  @Column({ type: 'jsonb', default: {} })
  input_data: any;

  @Column({ type: 'jsonb', default: {} })
  output_data: any;

  @Column({ type: 'jsonb', default: {} })
  target_entities: any;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'integer', default: 0 })
  retry_count: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  executed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  executed_by_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
