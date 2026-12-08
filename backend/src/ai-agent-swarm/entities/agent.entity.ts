import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('ai_agents')
@Index(['tenantId', 'status'])
@Index(['type', 'status'])
export class Agent {
  @PrimaryColumn('uuid')
  agentId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ length: 50 })
  type: string;

  @Column({ length: 50, default: 'idle' })
  status: string;

  @Column('jsonb')
  configuration: any;

  @Column('jsonb', { nullable: true })
  capabilities: any;

  @Column('jsonb', { nullable: true })
  systemPrompt: any;

  @Column('jsonb', { nullable: true })
  tools: any[];

  @Column('jsonb', { nullable: true })
  memoryConfig: any;

  @Column('jsonb', { nullable: true })
  llmConfig: any;

  @Column({ default: 0 })
  executionCount: number;

  @Column({ default: 0 })
  successCount: number;

  @Column({ default: 0 })
  errorCount: number;

  @Column({ nullable: true })
  lastExecutedAt: Date;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isTemplate: boolean;

  @Column({ length: 100, nullable: true })
  templateId: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  costPerExecution: number;

  @Column({ nullable: true })
  deployedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}