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

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { WorkOrder } from './work-order.entity';

export enum WorkOrderTaskStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  BLOCKED = 'blocked',
}

export enum WorkOrderTaskType {
  INSPECTION = 'inspection',
  REPAIR = 'repair',
  REPLACE = 'replace',
  CALIBRATE = 'calibrate',
  TEST = 'test',
  CLEAN = 'clean',
  LUBRICATE = 'lubricate',
  ADJUST = 'adjust',
  INSTALL = 'install',
  REMOVE = 'remove',
  DOCUMENT = 'document',
  VERIFY = 'verify',
  CUSTOM = 'custom',
}

@Entity('field_work_order_tasks')
@Index(['organization_id', 'work_order_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assigned_technician_id'])
@Index(['work_order_id', 'sequence'])
export class WorkOrderTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  work_order_id: string;

  @ManyToOne(() => WorkOrder)
  @JoinColumn({ name: 'work_order_id' })
  work_order: WorkOrder;

  @Column({ type: 'int', default: 0 })
  sequence: number;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkOrderTaskType,
    default: WorkOrderTaskType.CUSTOM,
  })
  task_type: WorkOrderTaskType;

  @Column({
    type: 'enum',
    enum: WorkOrderTaskStatus,
    default: WorkOrderTaskStatus.PENDING,
  })
  status: WorkOrderTaskStatus;

  @Column({ nullable: true })
  assigned_technician_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_technician_id' })
  assigned_technician: User;

  @Column({ nullable: true })
  estimated_duration_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  actual_duration_minutes: number;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column('simple-json', { nullable: true })
  instructions: Array<{
    step: number;
    description: string;
    expected_result?: string;
    pass_criteria?: string;
  }>;

  @Column('simple-json', { nullable: true })
  required_parts: Array<{
    part_id: string;
    part_name: string;
    quantity: number;
    consumed: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  readings: Array<{
    parameter: string;
    value: string;
    unit: string;
    min?: string;
    max?: string;
    passed?: boolean;
    timestamp: Date;
  }>;

  @Column('simple-json', { nullable: true })
  findings: Array<{
    severity: 'info' | 'warning' | 'critical';
    description: string;
    recommendation?: string;
    photos?: string[];
  }>;

  @Column('simple-json', { nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    url: string;
    type: 'image' | 'document' | 'video';
    uploaded_at: Date;
    uploaded_by: string;
  }>;

  @Column('simple-json', { nullable: true })
  custom_fields: Record<string, any>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true })
  blocked_by_task_id: string;

  @ManyToOne(() => WorkOrderTask, { nullable: true })
  @JoinColumn({ name: 'blocked_by_task_id' })
  blocked_by: WorkOrderTask;

  @OneToMany(() => WorkOrderTask, (t) => t.blocked_by)
  blocking_tasks: WorkOrderTask[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}