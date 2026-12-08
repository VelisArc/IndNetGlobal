import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { SwarmAgent } from './swarm-agent.entity';
import { SwarmTask } from './swarm-task.entity';

export const SWARM_STATUS = [
  'draft',
  'active',
  'paused',
  'scaling',
  'degraded',
  'stopped',
  'archived',
] as const;

export type SwarmStatus = (typeof SWARM_STATUS)[number];

export const SWARM_TOPOLOGY = [
  'star',
  'mesh',
  'ring',
  'hierarchical',
  'swarm',
  'adaptive',
] as const;

export type SwarmTopology = (typeof SWARM_TOPOLOGY)[number];

// Re-exported enums from sibling entity files for convenient importing
export {
  SWARM_AGENT_STATUS,
  type SwarmAgentStatus,
  SwarmAgentRole,
  AGENT_ROLE,
  type AgentRole,
} from './swarm-agent.entity';
export {
  SWARM_TASK_STATUS,
  SwarmTaskStatus,
} from './swarm-task.entity';
export {
  ExecutionStatus,
  ExecutionPhase,
} from './swarm-execution.entity';
export {
  SwarmTaskPriority,
  SwarmTaskPriorityEnum,
  SWARM_TASK_PRIORITY,
  type SwarmTaskPriorityValue,
} from './swarm-task.entity';
export {
  SwarmTaskType,
  SWARM_TASK_TYPE,
} from './swarm-task.entity';
export {
  SWARM_EXECUTION_STATUS,
  type SwarmExecutionStatus,
  type SwarmExecution,
} from './swarm-execution.entity';
export {
  CONSENSUS_STATUS,
  type ConsensusStatus,
  CONSENSUS_MECHANISM,
  type ConsensusMechanism,
} from './swarm-consensus.entity';
export {
  SWARM_MESSAGE_TYPE,
  type SwarmMessageType,
  SWARM_MESSAGE_PRIORITY,
  type SwarmMessagePriority,
} from './swarm-message.entity';

@Entity('agent_swarms')
@Index(['organization_id'])
@Index(['status'])
@Index(['topology'])
@Index(['created_at'])
export class AgentSwarm {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ nullable: true, type: 'text' })
  description: string | null;

  @Column({ length: 30, default: 'draft' })
  status: SwarmStatus;

  @Column({ length: 30, default: 'swarm' })
  topology: SwarmTopology;

  @Column({ default: 0 })
  min_agents: number;

  @Column({ default: 3 })
  max_agents: number;

  @Column({ default: 3 })
  target_agent_count: number;

  @Column({ type: 'simple-json', nullable: true })
  capabilities: string[];

  @Column({ type: 'simple-json', nullable: true })
  resource_budget: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  health_thresholds: Record<string, any>;

  @Column({ default: 0 })
  total_tasks: number;

  @Column({ default: 0 })
  completed_tasks: number;

  @Column({ default: 0 })
  failed_tasks: number;

  @Column({ type: 'simple-json', nullable: true })
  last_health_check: Record<string, any>;

  @Column({ nullable: true, type: Date })
  last_active_at: Date | null;

  @Column({ nullable: true, type: Date })
  archived_at: Date | null;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // CamelCase aliases for TypeORM mapping
  get organizationId(): string {
    return this.organization_id;
  }
  set organizationId(value: string) {
    this.organization_id = value;
  }

  // CamelCase aliases for TypeORM mapping
  get createdAt(): Date {
    return this.created_at;
  }
  set createdAt(value: Date) {
    this.created_at = value;
  }

  get updatedAt(): Date {
    return this.updated_at;
  }
  set updatedAt(value: Date) {
    this.updated_at = value;
  }

  get createdBy(): string {
    return this.created_by;
  }
  set createdBy(value: string) {
    this.created_by = value;
  }

  // Inverse relations
  @OneToMany(() => SwarmAgent, (agent) => agent.swarm)
  agents: SwarmAgent[];

  @OneToMany(() => SwarmTask, (task) => task.swarm)
  tasks: SwarmTask[];
}
