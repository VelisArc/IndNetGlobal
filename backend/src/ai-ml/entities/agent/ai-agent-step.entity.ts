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
import { AiAgentEntity } from './ai-agent.entity';

export enum AgentStepType {
  LLM_CALL = 'llm_call',
  TOOL_CALL = 'tool_call',
  CONDITION = 'condition',
  LOOP = 'loop',
  PARALLEL = 'parallel',
  APPROVAL = 'approval',
  NOTIFICATION = 'notification',
  DATA_FETCH = 'data_fetch',
  DATA_TRANSFORM = 'data_transform',
  API_CALL = 'api_call',
  HUMAN_TASK = 'human_task',
  WAIT = 'wait',
  SUB_AGENT = 'sub_agent',
}

export enum AgentStepStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  WAITING_APPROVAL = 'waiting_approval',
  WAITING_HUMAN = 'waiting_human',
}

@Entity('ai_agent_steps')
@Index(['agent_id', 'order_index'])
@Index(['execution_id', 'step_id'])
export class AiAgentStepEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  agent_id: string;

  @ManyToOne(() => AiAgentEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgentEntity;

  @Column({ type: 'uuid', nullable: true })
  execution_id: string;

  @Column({ length: 100 })
  step_id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AgentStepType,
    default: AgentStepType.LLM_CALL,
  })
  step_type: AgentStepType;

  @Column({ type: 'int', default: 0 })
  order_index: number;

  @Column({ type: 'jsonb', default: {} })
  config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  input_mapping: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  output_mapping: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', default: [] })
  depends_on: string[];

  @Column({ type: 'boolean', default: false })
  is_parallel: boolean;

  @Column({ length: 100, nullable: true })
  parallel_group_id: string;

  @Column({ type: 'int', default: 1 })
  max_retries: number;

  @Column({ type: 'int', default: 30 })
  timeout_seconds: number;

  @Column({ type: 'boolean', default: false })
  continue_on_failure: boolean;

  @Column({ type: 'jsonb', default: {} })
  fallback_config: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
