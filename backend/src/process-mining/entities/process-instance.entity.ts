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
import { ProcessModelEntity } from './process-model.entity';
import { ProcessEventEntity } from './process-event.entity';

export enum ProcessInstanceStatus {
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
  WAITING = 'waiting',
}

export interface ProcessInstanceAttributes {
  priority?: number;
  channel?: string;
  region?: string;
  customerSegment?: string;
  productCategory?: string;
  supplierId?: string;
  warehouseId?: string;
  customAttributes?: Record<string, any>;
}

export interface ProcessInstanceTimeline {
  startTime: Date;
  endTime?: Date;
  currentActivity?: string;
  activities: Array<{
    activityId: string;
    activityName: string;
    startTime: Date;
    endTime?: Date;
    duration?: number;
    resource?: string;
    status: 'completed' | 'in_progress' | 'pending' | 'skipped' | 'failed';
    waitingTime?: number;
    metadata?: Record<string, any>;
  }>;
}

@Entity('process_instances')
@Index(['processModelId', 'status'])
@Index(['processModelId', 'caseId'])
@Index(['caseId'], { unique: true })
@Index(['startTime'])
export class ProcessInstanceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'process_model_id' })
  processModelId: string;

  @Column({ name: 'case_id' })
  caseId: string;

  @Column({ type: 'enum', enum: ProcessInstanceStatus, default: ProcessInstanceStatus.RUNNING })
  status: ProcessInstanceStatus;

  @Column({ type: 'jsonb', nullable: true })
  attributes: ProcessInstanceAttributes;

  @Column({ type: 'jsonb', nullable: true })
  timeline: ProcessInstanceTimeline;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime: Date;

  @Column({ name: 'end_time', type: 'timestamptz', nullable: true })
  endTime: Date | null;

  @Column({ name: 'duration_seconds', nullable: true })
  durationSeconds: number;

  @Column({ name: 'variant_id', nullable: true })
  variantId: string;

  @Column({ name: 'conformance_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  conformanceScore: number;

  @Column({ name: 'deviations', type: 'jsonb', nullable: true })
  deviations: Array<{
    type: 'skip' | 'insert' | 'reorder' | 'attribute_mismatch' | 'missing_resource' | 'timing_violation';
    activityId: string;
    expectedActivityId?: string;
    actualActivityId?: string;
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    timestamp: Date;
    expectedValue?: any;
    actualValue?: any;
  }>;

  @Column({ name: 'root_cause_tags', type: 'jsonb', nullable: true })
  rootCauseTags: string[];

  @Column({ name: 'automation_candidates', type: 'jsonb', nullable: true })
  automationCandidates: Array<{
    activityId: string;
    activityName: string;
    automationPotential: number;
    estimatedSavings: number;
    complexity: 'low' | 'medium' | 'high';
  }>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ProcessModelEntity, (model) => model.instances)
  @JoinColumn({ name: 'process_model_id' })
  processModel: ProcessModelEntity;

  @OneToMany(() => ProcessEventEntity, (event) => event.processInstance)
  events: ProcessEventEntity[];
}
