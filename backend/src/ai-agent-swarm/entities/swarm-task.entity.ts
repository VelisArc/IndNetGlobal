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
import { AgentSwarm } from './agent-swarm.entity';

export const SWARM_TASK_STATUS = [
  'pending',
  'assigned',
  'in_progress',
  'blocked',
  'completed',
  'failed',
  'cancelled',
  'delegated',
] as const;

export type SwarmTaskStatus = (typeof SWARM_TASK_STATUS)[number];

export const SWARM_TASK_PRIORITY = [
  'low',
  'medium',
  'high',
  'critical',
] as const;

export type SwarmTaskPriority = (typeof SWARM_TASK_PRIORITY)[number];

export const SWARM_TASK_TYPE = [
  'analysis',
  'negotiation',
  'matching',
  'optimization',
  'monitoring',
  'forecasting',
  'generation',
  'coordination',
] as const;

export type SwarmTaskType = (typeof SWARM_TASK_TYPE)[number];

@Entity('swarm_tasks')
@Index(['organization_id'])
@Index(['swarm_id'])
@Index(['status'])
@Index(['priority'])
@Index(['task_type'])
@Index(['created_at'])
@Index(['assigned_agent_id'])
export class SwarmTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  swarm_id: string;

  @ManyToOne(() => AgentSwarm)
  @JoinColumn({ name: 'swarm_id' })
  swarm: AgentSwarm;

  @Column({ length: 200 })
  name: string;

  @Column({ nullable: true, type: 'text' })
  description: string | null;

  @Column({ length: 30, default: 'analysis' })
  task_type: SwarmTaskType;

  @Column({ length: 20, default: 'medium' })
  priority: SwarmTaskPriority;

  @Column({ length: 30, default: 'pending' })
  status: SwarmTaskStatus;

  @Column({ type: 'simple-json', nullable: true })
  input_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  required_capabilities: string[];

  @Column({ type: 'simple-json', nullable: true })
  result_data: Record<string, any>;

  @Column({ nullable: true })
  assigned_agent_id: string | null;

  @Column({ type: 'simple-json', nullable: true })
  agent_scores: Record<string, number>;

  @Column({ default: 0 })
  delegation_count: number;

  @Column({ default: 0 })
  retry_count: number;

  @Column({ default: 0 })
  max_retries: number;

  @Column({ type: 'simple-json', nullable: true })
  consensus: Record<string, any>;

  @Column({ nullable: true, type: Date })
  scheduled_at: Date | null;

  @Column({ nullable: true, type: Date })
  started_at: Date | null;

  @Column({ nullable: true, type: Date })
  completed_at: Date | null;

  @Column({ nullable: true, type: Date })
  deadline_at: Date | null;

  @Column({ nullable: true, type: Date })
  cancelled_at: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  error_info: Record<string, any>;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
