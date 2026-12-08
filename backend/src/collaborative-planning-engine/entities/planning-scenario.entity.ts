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

export enum PlanningScenarioType {
  DEMAND_PLANNING = 'demand_planning',
  SUPPLY_PLANNING = 'supply_planning',
  PRODUCTION_PLANNING = 'production_planning',
  FINANCIAL_PLANNING = 'financial_planning',
  CAPACITY_PLANNING = 'capacity_planning',
  SCENARIO_ANALYSIS = 'scenario_analysis',
}

export enum PlanningScenarioStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
}

export enum PlanningStepStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  BLOCKED = 'blocked',
}

@Entity('planning_scenarios')
@Index(['organization_id', 'status'])
@Index(['scenario_type'])
@Index(['created_at'])
export class PlanningScenario {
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

  @Column({ type: 'enum', enum: PlanningScenarioType })
  scenario_type: PlanningScenarioType;

  @Column({ type: 'enum', enum: PlanningScenarioStatus, default: PlanningScenarioStatus.DRAFT })
  status: PlanningScenarioStatus;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'jsonb', default: {} })
  assumptions: any;

  @Column({ type: 'jsonb', default: {} })
  constraints: any;

  @Column({ type: 'jsonb', default: {} })
  drivers: any;

  @Column({ type: 'jsonb', default: [] })
  scenarios: any[];

  @Column({ type: 'jsonb', default: [] })
  steps: any[];

  @Column({ type: 'jsonb', default: {} })
  results: any;

  @Column({ type: 'jsonb', default: {} })
  comparisons: any;

  @Column({ type: 'integer', default: 0 })
  total_steps: number;

  @Column({ type: 'integer', default: 0 })
  completed_steps: number;

  @Column({ type: 'jsonb', default: [] })
  stakeholders: any[];

  @Column({ type: 'text', nullable: true })
  approved_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  approved_at: Date;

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

@Entity('planning_collaborations')
@Index(['organization_id', 'scenario_id'])
@Index(['user_id'])
@Index(['created_at'])
export class PlanningCollaboration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  scenario_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ type: 'jsonb', default: {} })
  annotations: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'integer', default: 0 })
  upvotes: number;

  @Column({ type: 'integer', default: 0 })
  downvotes: number;

  @Column({ type: 'boolean', default: false })
  is_resolved: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by_id: string;

  @CreateDateColumn()
  created_at: Date;
}
