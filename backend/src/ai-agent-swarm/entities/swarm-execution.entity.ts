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

export const SWARM_EXECUTION_STATUS = [
  'queued',
  'running',
  'completed',
  'failed',
  'cancelled',
  'paused',
] as const;

export type SwarmExecutionStatus = (typeof SWARM_EXECUTION_STATUS)[number];

@Entity('swarm_executions')
@Index(['organization_id'])
@Index(['swarm_id'])
@Index(['status'])
@Index(['started_at'])
export class SwarmExecution {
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

  @Column({ length: 30, default: 'queued' })
  status: SwarmExecutionStatus;

  @Column({ type: 'simple-json', nullable: true })
  trigger_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  output_data: Record<string, any>;

  @Column({ default: 0 })
  task_count: number;

  @Column({ default: 0 })
  completed_task_count: number;

  @Column({ default: 0 })
  failed_task_count: number;

  @Column({ default: 0 })
  consensus_count: number;

  @Column({ default: 0 })
  total_latency_ms: number;

  @Column({ nullable: true, type: Date })
  started_at: Date | null;

  @Column({ nullable: true, type: Date })
  completed_at: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  error_info: Record<string, any>;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
