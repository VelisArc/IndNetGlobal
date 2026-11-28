import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../../iam/entities/organization.entity';
import { AiAgentExecutionEntity } from './ai-agent-execution.entity';
import { AiAgentStepEntity } from './ai-agent-step.entity';

export enum AgentType {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SUPPLIER_MANAGEMENT = 'supplier_management',
  COST_OPTIMIZATION = 'cost_optimization',
  DEMAND_FORECASTING = 'demand_forecasting',
  RISK_ASSESSMENT = 'risk_assessment',
  WORKFLOW_AUTOMATION = 'workflow_automation',
  NEGOTIATION = 'negotiation',
  COMPLIANCE = 'compliance',
  CUSTOM = 'custom',
}

export enum AgentStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PAUSED = 'paused',
  ERROR = 'error',
  TRAINING = 'training',
}

export enum AgentTriggerType {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT = 'event',
  WEBHOOK = 'webhook',
  THRESHOLD = 'threshold',
  CHAT = 'chat',
}

@Entity('ai_ml_agents')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'trigger_type'])
export class AiAgentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AgentType,
    default: AgentType.CUSTOM,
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
    enum: AgentTriggerType,
    default: AgentTriggerType.MANUAL,
  })
  trigger_type: AgentTriggerType;

  @Column({ type: 'jsonb', default: {} })
  trigger_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  goals: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  constraints: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  tools: Record<string, any>;

  @Column({ length: 100, nullable: true })
  llm_model: string;

  @Column({ length: 100, nullable: true })
  llm_provider: string;

  @Column({ type: 'jsonb', default: {} })
  llm_parameters: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  system_prompt: string;

  @Column({ type: 'int', default: 10 })
  max_iterations: number;

  @Column({ type: 'int', default: 300 })
  timeout_seconds: number;

  @Column({ type: 'boolean', default: false })
  requires_approval: boolean;

  @Column({ type: 'jsonb', default: {} })
  approval_config: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_executed_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'jsonb', default: {} })
  metrics: Record<string, any>;

  @OneToMany(() => AiAgentExecutionEntity, (execution) => execution.agent)
  executions: AiAgentExecutionEntity[];

  @OneToMany(() => AiAgentStepEntity, (step) => step.agent)
  steps: AiAgentStepEntity[];

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
