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

export const SWARM_MESSAGE_TYPE = [
  'task_request',
  'task_response',
  'heartbeat',
  'status_update',
  'consensus_proposal',
  'consensus_vote',
  'delegation',
  'handoff',
  'alert',
  'coordination',
] as const;

export type SwarmMessageType = (typeof SWARM_MESSAGE_TYPE)[number];

export const SWARM_MESSAGE_PRIORITY = [
  'low',
  'medium',
  'high',
  'critical',
] as const;

export type SwarmMessagePriority = (typeof SWARM_MESSAGE_PRIORITY)[number];

@Entity('swarm_messages')
@Index(['organization_id'])
@Index(['swarm_id'])
@Index(['message_type'])
@Index(['priority'])
@Index(['created_at'])
@Index(['parent_message_id'])
export class SwarmMessage {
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
  from_agent_id: string;

  @Column({ nullable: true })
  to_agent_id: string | null;

  @Column({ length: 40, default: 'coordination' })
  message_type: SwarmMessageType;

  @Column({ length: 20, default: 'medium' })
  priority: SwarmMessagePriority;

  @Column({ type: 'simple-json', nullable: true })
  payload: Record<string, any>;

  @Column({ nullable: true })
  parent_message_id: string | null;

  @Column({ default: 0 })
  delivery_attempts: number;

  @Column({ default: 0 })
  max_delivery_attempts: number;

  @Column({ default: false })
  delivered: boolean;

  @Column({ nullable: true, type: Date })
  delivered_at: Date | null;

  @Column({ nullable: true, type: Date })
  expires_at: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  error_info: Record<string, any>;

  @Column({ nullable: true, type: Date })
  read_at: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  read_by: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
