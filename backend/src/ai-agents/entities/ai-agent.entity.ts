import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AgentExecutionEntity } from './agent-execution.entity';
import { AgentMemoryEntity } from './agent-memory.entity';

export enum AgentType {
  PROCUREMENT_ASSISTANT = 'procurement_assistant',
  SUPPLIER_MATCHER = 'supplier_matcher',
  RISK_ANALYZER = 'risk_analyzer',
  NEGOTIATION_AGENT = 'negotiation_agent',
  INVENTORY_OPTIMIZER = 'inventory_optimizer',
  DEMAND_FORECASTER = 'demand_forecaster',
  CONTRACT_REVIEWER = 'contract_reviewer',
  COMPLIANCE_CHECKER = 'compliance_checker',
  COST_OPTIMIZER = 'cost_optimizer',
  CUSTOM = 'custom',
}

export enum AgentStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  TRAINING = 'training',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
}

export enum AgentAutonomyLevel {
  ASSISTED = 'assisted',      // Human-in-the-loop, suggests actions
  SUPERVISED = 'supervised',  // Executes with human approval
  AUTONOMOUS = 'autonomous',  // Fully autonomous within guardrails
}

@Entity('ai_agents')
@Index(['organization_id', 'type'])
@Index(['status', 'autonomy_level'])
export class AiAgentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AgentType,
  })
  type: AgentType;

  @Column({
    type: 'enum',
    enum: AgentStatus,
    default: AgentStatus.INACTIVE,
  })
  status: AgentStatus;

  @Column({
    type: 'enum',
    enum: AgentAutonomyLevel,
    default: AgentAutonomyLevel.ASSISTED,
  })
  autonomy_level: AgentAutonomyLevel;

  @Column({ type: 'jsonb' })
  configuration: {
    model?: string;
    temperature?: number;
    max_tokens?: number;
    system_prompt?: string;
    guardrails?: {
      max_actions_per_execution?: number;
      allowed_tools?: string[];
      forbidden_actions?: string[];
      require_approval_for?: string[];
      spending_limits?: Record<string, number>;
      data_access_scope?: string[];
    };
    scheduling?: {
      enabled: boolean;
      cron_expression?: string;
      timezone?: string;
      trigger_conditions?: Record<string, any>;
    };
    memory?: {
      short_term_ttl_hours?: number;
      long_term_enabled?: boolean;
      max_memories?: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    tools: string[];
    data_sources: string[];
    integrations: string[];
    languages: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  performance_metrics: {
    total_executions: number;
    successful_executions: number;
    failed_executions: number;
    avg_execution_time_ms: number;
    last_execution_at: Date | null;
    success_rate: number;
  };

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  parent_agent_id: string; // For agent hierarchies

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => AgentExecutionEntity, (e) => e.agent)
  executions: AgentExecutionEntity[];

  @OneToMany(() => AgentMemoryEntity, (m) => m.agent)
  memories: AgentMemoryEntity[];
}