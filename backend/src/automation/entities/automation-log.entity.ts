import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { AutomationEntity } from './automation.entity';
import { AutomationExecutionEntity } from './automation-execution.entity';
import { AutomationStepEntity } from './automation-step.entity';

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export enum LogCategory {
  EXECUTION = 'execution',
  STEP = 'step',
  VARIABLE = 'variable',
  TRIGGER = 'trigger',
  ERROR = 'error',
  PERFORMANCE = 'performance',
  AUDIT = 'audit',
}

@Entity('automation_logs')
@Index(['automation_id', 'created_at'])
@Index(['execution_id', 'created_at'])
@Index(['step_id', 'created_at'])
@Index(['level', 'created_at'])
export class AutomationLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  automation_id: string;

  @Column({ type: 'uuid', nullable: true })
  execution_id: string;

  @Column({ type: 'uuid', nullable: true })
  step_id: string;

  @Column({
    type: 'enum',
    enum: LogLevel,
    default: LogLevel.INFO,
  })
  level: LogLevel;

  @Column({
    type: 'enum',
    enum: LogCategory,
    default: LogCategory.EXECUTION,
  })
  category: LogCategory;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'jsonb', default: {} })
  context: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  before_state: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  after_state: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => AutomationEntity, (automation) => automation.logs)
  @JoinColumn({ name: 'automation_id' })
  automation: AutomationEntity;

  @ManyToOne(() => AutomationExecutionEntity)
  @JoinColumn({ name: 'execution_id' })
  execution: AutomationExecutionEntity;

  @ManyToOne(() => AutomationStepEntity)
  @JoinColumn({ name: 'step_id' })
  step: AutomationStepEntity;
}
