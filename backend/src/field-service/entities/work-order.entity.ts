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
import { WorkOrderTask } from './work-order-task.entity';
import { Dispatch } from './dispatch.entity';

export enum WorkOrderStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  SCHEDULED = 'scheduled',
  DISPATCHED = 'dispatched',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CLOSED = 'closed',
}

export enum WorkOrderPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
  EMERGENCY = 'emergency',
}

export enum WorkOrderType {
  INSTALLATION = 'installation',
  MAINTENANCE = 'maintenance',
  REPAIR = 'repair',
  INSPECTION = 'inspection',
  UPGRADE = 'upgrade',
  REMOVAL = 'removal',
  EMERGENCY = 'emergency',
  PREVENTIVE = 'preventive',
  CALIBRATION = 'calibration',
  TRAINING = 'training',
}

@Entity('field_work_orders')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'priority'])
@Index(['organization_id', 'scheduled_start'])
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'assigned_technician_id'])
@Index(['work_order_number'], { unique: true })
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50 })
  work_order_number: string; // Human-readable number like WO-2024-001234

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: WorkOrderType,
    default: WorkOrderType.MAINTENANCE,
  })
  type: WorkOrderType;

  @Column({
    type: 'enum',
    enum: WorkOrderStatus,
    default: WorkOrderStatus.DRAFT,
  })
  status: WorkOrderStatus;

  @Column({
    type: 'enum',
    enum: WorkOrderPriority,
    default: WorkOrderPriority.MEDIUM,
  })
  priority: WorkOrderPriority;

  @Column({ nullable: true })
  customer_id: string; // Reference to customer/account

  @Column({ length: 255, nullable: true })
  customer_name: string;

  @Column({ nullable: true })
  site_id: string; // Reference to site/location

  @Column({ length: 255, nullable: true })
  site_name: string;

  @Column({ type: 'text', nullable: true })
  site_address: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  site_latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  site_longitude: number;

  @Column({ nullable: true })
  contact_name: string;

  @Column({ nullable: true })
  contact_phone: string;

  @Column({ nullable: true })
  contact_email: string;

  @Column({ nullable: true })
  requested_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'requested_by' })
  requester: User;

  @Column({ nullable: true })
  assigned_technician_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_technician_id' })
  assigned_technician: User;

  @Column({ nullable: true })
  assigned_team_id: string;

  @Column({ nullable: true })
  supervisor_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'supervisor_id' })
  supervisor: User;

  @Column({ nullable: true })
  service_contract_id: string; // Reference to service contract

  @Column({ nullable: true })
  sla_id: string; // Reference to SLA

  @Column({ nullable: true })
  scheduled_start: Date;

  @Column({ nullable: true })
  scheduled_end: Date;

  @Column({ nullable: true })
  actual_start: Date;

  @Column({ nullable: true })
  actual_end: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  estimated_duration_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  actual_duration_hours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  actual_cost: number;

  @Column({ length: 10, nullable: true })
  currency: string;

  @Column('simple-json', { nullable: true })
  required_skills: string[]; // Skill IDs or names

  @Column('simple-json', { nullable: true })
  required_parts: Array<{
    part_id: string;
    part_name: string;
    quantity: number;
    unit_cost?: number;
    total_cost?: number;
    consumed?: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  required_tools: Array<{
    tool_id: string;
    tool_name: string;
    quantity: number;
  }>;

  @Column('simple-json', { nullable: true })
  safety_requirements: Array<{
    requirement: string;
    mandatory: boolean;
    completed: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  checklists: Array<{
    id: string;
    name: string;
    items: Array<{
      id: string;
      description: string;
      completed: boolean;
      notes?: string;
      completed_at?: Date;
      completed_by?: string;
    }>;
  }>;

  @Column('simple-json', { nullable: true })
  attachments: Array<{
    id: string;
    name: string;
    url: string;
    type: 'image' | 'document' | 'video' | 'audio';
    size_bytes: number;
    uploaded_at: Date;
    uploaded_by: string;
  }>;

  @Column('simple-json', { nullable: true })
  custom_fields: Record<string, any>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  completion_notes: string;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ nullable: true })
  parent_work_order_id: string; // For sub-work orders

  @ManyToOne(() => WorkOrder, { nullable: true })
  @JoinColumn({ name: 'parent_work_order_id' })
  parent_work_order: WorkOrder;

  @OneToMany(() => WorkOrder, (wo) => wo.parent_work_order)
  child_work_orders: WorkOrder[];

  @OneToMany(() => WorkOrderTask, (t) => t.work_order)
  tasks: WorkOrderTask[];

  @OneToMany(() => Dispatch, (d) => d.work_order)
  dispatches: Dispatch[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
