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

export const SWARM_AGENT_STATUS = [
  'registering',
  'active',
  'idle',
  'busy',
  'degraded',
  'draining',
  'failed',
  'offline',
  'retired',
] as const;

export type SwarmAgentStatus = (typeof SWARM_AGENT_STATUS)[number];

export const AGENT_ROLE = [
  'coordinator',
  'worker',
  'specialist',
  'sentinel',
  'analyst',
  'negotiator',
  'observer',
] as const;

export type AgentRole = (typeof AGENT_ROLE)[number];

@Entity('swarm_agents')
@Index(['organization_id'])
@Index(['swarm_id'])
@Index(['status'])
@Index(['role'])
@Index(['last_heartbeat'])
export class SwarmAgent {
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

  @Column({ length: 30, default: 'registering' })
  status: SwarmAgentStatus;

  @Column({ length: 30, default: 'worker' })
  role: AgentRole;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: string[];

  @Column({ type: 'simple-json', nullable: true })
  specializations: string[];

  @Column({ type: 'simple-json', nullable: true })
  resource_profile: Record<string, any>;

  @Column({ default: 0 })
  task_count: number;

  @Column({ default: 0 })
  success_count: number;

  @Column({ default: 0 })
  failure_count: number;

  @Column({ default: 0 })
  average_latency_ms: number;

  @Column({ default: 1 })
  weight: number;

  @Column({ default: 0 })
  reputation_score: number;

  @Column({ nullable: true, type: Date })
  last_heartbeat: Date | null;

  @Column({ nullable: true, type: Date })
  last_task_at: Date | null;

  @Column({ nullable: true, type: Date })
  retired_at: Date | null;

  @Column({ nullable: true, type: Date })
  drained_at: Date | null;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
