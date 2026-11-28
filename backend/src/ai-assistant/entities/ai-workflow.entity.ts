import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { AiAssistantEntity } from './ai-assistant.entity';
import { AiWorkflowStepEntity } from './ai-workflow-step.entity';

export enum WorkflowStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum WorkflowTriggerType {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT_DRIVEN = 'event_driven',
  WEBHOOK = 'webhook',
  API = 'api',
  CONDITION = 'condition',
}

export enum WorkflowCategory {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SUPPLIER_MANAGEMENT = 'supplier_management',
  QUOTE_PROCESSING = 'quote_processing',
  ORDER_MANAGEMENT = 'order_management',
  SHIPMENT_TRACKING = 'shipment_tracking',
  PAYMENT_PROCESSING = 'payment_processing',
  COMPLIANCE = 'compliance',
  REPORTING = 'reporting',
  NOTIFICATION = 'notification',
  DATA_SYNC = 'data_sync',
  CUSTOM = 'custom',
}

@Entity('ai_workflows')
@Index(['organization_id', 'status'])
@Index(['trigger_type', 'status'])
@Index(['assistant_id', 'created_at'])
@Index(['category', 'status'])
export class AiWorkflowEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  assistant_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkflowCategory,
    default: WorkflowCategory.CUSTOM,
  })
  category: WorkflowCategory;

  @Column({
    type: 'enum',
    enum: WorkflowStatus,
    default: WorkflowStatus.DRAFT,
  })
  status: WorkflowStatus;

  @Column({
    type: 'enum',
    enum: WorkflowTriggerType,
    default: WorkflowTriggerType.MANUAL,
  })
  trigger_type: WorkflowTriggerType;

  @Column({ type: 'jsonb', default: {} })
  trigger_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  definition: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  settings: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  failure_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_executed_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  next_scheduled_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  paused_at: Date;

  @Column({ type: 'uuid', nullable: true })
  paused_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => AiAssistantEntity, (assistant) => assistant.workflows)
  @JoinColumn({ name: 'assistant_id' })
  assistant: AiAssistantEntity;

  @OneToMany(() => AiWorkflowStepEntity, (step) => step.workflow)
  steps: AiWorkflowStepEntity[];
}
