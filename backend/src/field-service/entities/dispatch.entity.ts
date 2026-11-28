import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Technician } from './technician.entity';
import { WorkOrder } from './work-order.entity';

export enum DispatchStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  ACKNOWLEDGED = 'acknowledged',
  EN_ROUTE = 'en_route',
  ON_SITE = 'on_site',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REASSIGNED = 'reassigned',
}

export enum DispatchPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
  EMERGENCY = 'emergency',
}

@Entity('field_dispatches')
@Index(['organization_id', 'technician_id'])
@Index(['organization_id', 'work_order_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'scheduled_at'])
export class Dispatch {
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

  @Column()
  technician_id: string;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Technician;

  @Column({
    type: 'enum',
    enum: DispatchStatus,
    default: DispatchStatus.PENDING,
  })
  status: DispatchStatus;

  @Column({
    type: 'enum',
    enum: DispatchPriority,
    default: DispatchPriority.NORMAL,
  })
  priority: DispatchPriority;

  @Column({ nullable: true })
  dispatched_by: string; // User ID who created dispatch

  @Column({ nullable: true })
  scheduled_at: Date;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ nullable: true })
  en_route_at: Date;

  @Column({ nullable: true })
  on_site_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  cancelled_at: Date;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column('simple-json', { nullable: true })
  route: {
    origin: {
      latitude: number;
      longitude: number;
      address?: string;
    };
    destination: {
      latitude: number;
      longitude: number;
      address?: string;
    };
    waypoints?: Array<{
      latitude: number;
      longitude: number;
      address?: string;
      order: number;
    }>;
    distance_km: number;
    estimated_duration_minutes: number;
    actual_distance_km?: number;
    actual_duration_minutes?: number;
    polyline?: string;
  };

  @Column('simple-json', { nullable: true })
  tracking: {
    enabled: boolean;
    interval_seconds: number;
    current_location?: {
      latitude: number;
      longitude: number;
      accuracy: number;
      speed_kmh?: number;
      heading?: number;
      timestamp: Date;
    };
    history: Array<{
      latitude: number;
      longitude: number;
      timestamp: Date;
      speed_kmh?: number;
    }>;
  };

  @Column('simple-json', { nullable: true })
  checklist: Array<{
    id: string;
    description: string;
    required: boolean;
    completed: boolean;
    completed_at?: Date;
    notes?: string;
  }>;

  @Column('simple-json', { nullable: true })
  forms: Array<{
    id: string;
    name: string;
    fields: Array<{
      key: string;
      label: string;
      type: 'text' | 'number' | 'select' | 'checkbox' | 'photo' | 'signature';
      value: any;
      required: boolean;
    }>;
    submitted_at?: Date;
    submitted_by?: string;
  }>;

  @Column('simple-json', { nullable: true })
  communication_log: Array<{
    timestamp: Date;
    type: 'call' | 'sms' | 'email' | 'push' | 'radio' | 'in_person';
    direction: 'inbound' | 'outbound';
    from: string;
    to: string;
    duration_seconds?: number;
    summary?: string;
    recording_url?: string;
  }>;

  @Column('simple-json', { nullable: true })
  issues: Array<{
    id: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    reported_at: Date;
    reported_by: string;
    resolved: boolean;
    resolved_at?: Date;
    resolution?: string;
  }>;

  @Column('simple-json', { nullable: true })
  parts_used: Array<{
    part_id: string;
    part_name: string;
    quantity: number;
    unit_cost: number;
    total_cost: number;
    sourced_from: 'vehicle' | 'warehouse' | 'supplier' | 'customer';
  }>;

  @Column('simple-json', { nullable: true })
  time_entries: Array<{
    id: string;
    type: 'travel' | 'work' | 'break' | 'wait' | 'admin';
    start_time: Date;
    end_time: Date;
    duration_minutes: number;
    description?: string;
    billable: boolean;
  }>;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_travel_time_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_work_time_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_break_time_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_cost: number;

  @Column({ length: 10, nullable: true })
  currency: string;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}