import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_agent_tasks')
@Index(['tenantId', 'status'])
@Index(['agentId', 'status'])
@Index(['swarmId', 'status'])
@Index(['scheduledAt', 'status'])
export class AgentTask {
  @PrimaryColumn('uuid')
  taskId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100, nullable: true })
  agentId: string;

  @Column({ length: 100, nullable: true })
  swarmId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50 })
  type: string;

  @Column({ length: 20, default: 'pending' })
  status: string;

  @Column('jsonb')
  input: any;

  @Column('jsonb', { nullable: true })
  output: any;

  @Column('jsonb', { nullable: true })
  parameters: any;

  @Column('jsonb', { nullable: true })
  context: any;

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  startedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ default: 0 })
  retryCount: number;

  @Column({ default: 3 })
  maxRetries: number;

  @Column('text', { nullable: true })
  errorMessage: string;

  @Column('jsonb', { nullable: true })
  metadata: any;

  @Column({ default: 1 })
  priority: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}