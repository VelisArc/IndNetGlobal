import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { AutomationStepEntity } from './automation-step.entity';
import { AutomationTriggerEntity } from './automation-trigger.entity';
import { AutomationVariableEntity } from './automation-variable.entity';
import { AutomationExecutionEntity } from './automation-execution.entity';
import { AutomationLogEntity } from './automation-log.entity';

export enum AutomationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
  ERROR = 'error',
}

export enum AutomationCategory {
  PROCUREMENT = 'procurement',
  INVENTORY = 'inventory',
  SHIPMENT = 'shipment',
  PAYMENT = 'payment',
  SUPPLIER_MANAGEMENT = 'supplier_management',
  QUOTE_PROCESSING = 'quote_processing',
  ORDER_MANAGEMENT = 'order_management',
  COMPLIANCE = 'compliance',
  REPORTING = 'reporting',
  NOTIFICATION = 'notification',
  DATA_SYNC = 'data_sync',
  CUSTOM = 'custom',
}

@Entity('automations')
@Index(['organization_id', 'status'])
@Index(['category', 'status'])
@Index(['trigger_type', 'status'])
export class AutomationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AutomationCategory,
    default: AutomationCategory.CUSTOM,
  })
  category: AutomationCategory;

  @Column({
    type: 'enum',
    enum: AutomationStatus,
    default: AutomationStatus.DRAFT,
  })
  status: AutomationStatus;

  @Column({ type: 'varchar', length: 50, nullable: true })
  trigger_type: string;

  @Column({ type: 'jsonb', default: {} })
  trigger_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  settings: Record<string, any>;

  @Column({ type: 'int', default: 1 })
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

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => AutomationStepEntity, (step) => step.automation)
  steps: AutomationStepEntity[];

  @OneToMany(() => AutomationTriggerEntity, (trigger) => trigger.automation)
  triggers: AutomationTriggerEntity[];

  @OneToMany(() => AutomationVariableEntity, (variable) => variable.automation)
  variables: AutomationVariableEntity[];

  @OneToMany(() => AutomationExecutionEntity, (execution) => execution.automation)
  executions: AutomationExecutionEntity[];

  @OneToMany(() => AutomationLogEntity, (log) => log.automation)
  logs: AutomationLogEntity[];
}
