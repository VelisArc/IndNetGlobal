import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

export enum ToolExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  TIMED_OUT = 'timed_out',
}

@Entity('agent_tool_executions')
@Index(['toolId', 'createdAt'])
@Index(['executionId'], { unique: true })
@Index(['success', 'createdAt'])
export class AgentToolExecution {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  toolId: string;

  @Column('varchar', { length: 100 })
  executionId: string;

  @Column('jsonb', { nullable: true })
  input: any;

  @Column('jsonb', { nullable: true })
  output: any;

  @Column('boolean', { default: false })
  success: boolean;

  @Column({ type: 'enum', enum: ToolExecutionStatus, default: ToolExecutionStatus.PENDING })
  status: ToolExecutionStatus;

  @Column('text', { nullable: true })
  error: string;

  @Column('int', { default: 0 })
  executionTimeMs: number;

  @Column('int', { default: 0 })
  tokensUsed: number;

  @Column('decimal', { precision: 12, scale: 6, default: 0 })
  cost: string;

  @Column('int', { default: 0 })
  retries: number;

  @CreateDateColumn()
  createdAt: Date;
}
