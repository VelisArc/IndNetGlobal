import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { AiAgent } from './ai-agent.entity';

// One row per agent per day (the daily bucket). Hourly/weekly/monthly
// granularity is derived from these rows by the service at query time.
@Entity('ai_agent_analytics')
@Index('uq_ai_agent_analytics_agent_date', ['agentId', 'date'], { unique: true })
@Index('idx_ai_agent_analytics_org_date', ['organizationId', 'date'])
export class AiAgentAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'agent_id' })
  agentId: string;

  @ManyToOne(() => AiAgent, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'agent_id' })
  agent: AiAgent;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: Date, name: 'date' })
  date: Date;

  @Column({ type: 'int', default: 0, name: 'execution_count' })
  executionCount: number;

  @Column({ type: 'int', default: 0, name: 'success_count' })
  successCount: number;

  @Column({ type: 'int', default: 0, name: 'error_count' })
  errorCount: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, name: 'average_execution_time_ms' })
  averageExecutionTimeMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0, name: 'total_cost_usd' })
  totalCostUsd: number;

  @Column({ type: 'bigint', default: 0, name: 'total_tokens' })
  totalTokens: number;

  @Column({ type: 'int', default: 0, name: 'unique_users' })
  uniqueUsers: number;

  @Column({ type: 'int', default: 0, name: 'unique_conversations' })
  uniqueConversations: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
