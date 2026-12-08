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
import { SparePart } from './spare-part.entity';
import { MROWorkOrderPart } from './mro-work-order-part.entity';

export enum MROWorkOrderType {
  PREVENTIVE = 'preventive',
  CORRECTIVE = 'corrective',
  PREDICTIVE = 'predictive',
  INSPECTION = 'inspection',
  CALIBRATION = 'calibration',
  OVERHAUL = 'overhaul',
}

export enum MROWorkOrderStatus {
  DRAFT = 'draft',
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  PENDING_PARTS = 'pending_parts',
  COMPLETED = 'completed',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum MaintenancePriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

@Entity('mro_work_orders')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'workOrderNumber'], { unique: true })
@Index(['organizationId', 'assetId'])
@Index(['organizationId', 'scheduledDate'])
@Index(['workOrderNumber'], { unique: true })
export class MROWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  workOrderNumber: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: MROWorkOrderType })
  @Index()
  workOrderType: MROWorkOrderType;

  @Column({ type: 'enum', enum: MROWorkOrderStatus, default: MROWorkOrderStatus.DRAFT })
  @Index()
  status: MROWorkOrderStatus;

  @Column({ type: 'enum', enum: MaintenancePriority, default: MaintenancePriority.MEDIUM })
  @Index()
  priority: MaintenancePriority;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  assetId: string;

  @Column({ type: 'varchar', nullable: true })
  assetName: string;

  @Column({ type: 'varchar', nullable: true })
  assetTag: string;

  @Column({ type: 'varchar', nullable: true })
  location: string;

  @Column({ type: 'uuid', nullable: true })
  requestedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'requestedById' })
  requestedBy: User;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignedToId' })
  assignedTo: User;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledDate: Date;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  estimatedHours: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actualHours: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  estimatedCost: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  actualCost: number;

  @Column({ type: 'text', nullable: true })
  failureCode: string;

  @Column({ type: 'text', nullable: true })
  resolutionCode: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => MROWorkOrderPart, (part) => part.workOrder, { cascade: true })
  parts: MROWorkOrderPart[];
}
