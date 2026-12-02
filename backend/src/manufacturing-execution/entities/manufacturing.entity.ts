import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum WorkOrderStatus {
  PLANNED = 'planned',
  RELEASED = 'released',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  CLOSED = 'closed',
}

export enum WorkOrderType {
  PRODUCTION = 'production',
  REWORK = 'rework',
  MAINTENANCE = 'maintenance',
  PROTOTYPE = 'prototype',
  SAMPLE = 'sample',
}

export enum OperationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  SKIPPED = 'skipped',
  FAILED = 'failed',
}

export enum ResourceType {
  MACHINE = 'machine',
  TOOL = 'tool',
  WORKSTATION = 'workstation',
  OPERATOR = 'operator',
  MATERIAL = 'material',
}

export enum QualityCheckType {
  FIRST_ARTICLE = 'first_article',
  IN_PROCESS = 'in_process',
  FINAL = 'final',
  STATISTICAL = 'statistical',
}

export enum MaterialTransactionType {
  ISSUE = 'issue',
  RETURN = 'return',
  SCRAP = 'scrap',
  ADJUSTMENT = 'adjustment',
  TRANSFER = 'transfer',
}

@Entity('mes_work_orders')
@Index(['organizationId', 'workOrderNumber'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'productId'])
@Index(['organizationId', 'scheduledStartDate'])
export class MESWorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  workOrderNumber: string;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'enum', enum: WorkOrderType, default: WorkOrderType.PRODUCTION })
  workOrderType: WorkOrderType;

  @Column({ type: 'enum', enum: WorkOrderStatus, default: WorkOrderStatus.PLANNED })
  status: WorkOrderStatus;

  @Column({ type: 'int', default: 1 })
  priority: number;

  @Column({ type: 'decimal', precision: 10, scale: 3 })
  plannedQuantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  startedQuantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  completedQuantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  scrappedQuantity: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  scheduledStartDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  scheduledEndDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  actualStartDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  actualEndDate: Date;

  @Column({ type: 'uuid', nullable: true })
  bomId: string;

  @Column({ type: 'uuid', nullable: true })
  routingId: string;

  @Column({ type: 'jsonb', nullable: true })
  workInstructions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  releasedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'released_by_id' })
  releasedBy: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  releasedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  closedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'closed_by_id' })
  closedBy: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  closedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => MESWorkOrderOperation, (op) => op.workOrder)
  operations: MESWorkOrderOperation[];

  @OneToMany(() => MESMaterialTransaction, (txn) => txn.workOrder)
  materialTransactions: MESMaterialTransaction[];

  @OneToMany(() => MESQualityCheck, (qc) => qc.workOrder)
  qualityChecks: MESQualityCheck[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('mes_work_order_operations')
@Index(['workOrderId', 'sequence'], { unique: true })
@Index(['workOrderId', 'status'])
@Index(['resourceId', 'status'])
export class MESWorkOrderOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  workOrderId: string;

  @ManyToOne(() => MESWorkOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: MESWorkOrder;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ length: 255 })
  operationName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  resourceId: string;

  @ManyToOne(() => MESResource, { nullable: true })
  @JoinColumn({ name: 'resource_id' })
  resource: MESResource;

  @Column({ type: 'enum', enum: OperationStatus, default: OperationStatus.PENDING })
  status: OperationStatus;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  plannedQuantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  completedQuantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  scrappedQuantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  setupTimeMinutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  runTimeMinutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  actualSetupTimeMinutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  actualRunTimeMinutes: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  scheduledStartDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  scheduledEndDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  actualStartDate: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  actualEndDate: Date;

  @Column({ type: 'uuid', nullable: true })
  operatorId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'operator_id' })
  operator: User;

  @Column({ type: 'jsonb', nullable: true })
  workInstructions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  actualParameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => MESQualityCheck, (qc) => qc.operation)
  qualityChecks: MESQualityCheck[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('mes_resources')
@Index(['organizationId', 'resourceCode'], { unique: true })
@Index(['organizationId', 'resourceType'])
@Index(['organizationId', 'status'])
export class MESResource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  resourceCode: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ResourceType })
  resourceType: ResourceType;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'maintenance', 'retired'], default: 'active' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  location: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  maintenanceSchedule: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  calibrationSchedule: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastMaintenanceAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextMaintenanceAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastCalibrationAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  nextCalibrationAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('mes_material_transactions')
@Index(['workOrderId', 'transactionType'])
@Index(['productId', 'transactionType'])
@Index(['organizationId', 'transactionDate'])
export class MESMaterialTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  workOrderId: string;

  @ManyToOne(() => MESWorkOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: MESWorkOrder;

  @Column({ type: 'uuid', nullable: true })
  operationId: string;

  @ManyToOne(() => MESWorkOrderOperation, { nullable: true })
  @JoinColumn({ name: 'operation_id' })
  operation: MESWorkOrderOperation;

  @Column({ type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'enum', enum: MaterialTransactionType })
  transactionType: MaterialTransactionType;

  @Column({ type: 'decimal', precision: 10, scale: 3 })
  quantity: number;

  @Column({ length: 50, nullable: true })
  unitOfMeasure: string;

  @Column({ type: 'uuid', nullable: true })
  fromLocationId: string;

  @Column({ type: 'uuid', nullable: true })
  toLocationId: string;

  @Column({ type: 'uuid', nullable: true })
  lotId: string;

  @Column({ type: 'uuid', nullable: true })
  serialNumberId: string;

  @Column({ type: 'timestamp with time zone' })
  transactionDate: Date;

  @Column({ type: 'uuid', nullable: true })
  performedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'performed_by_id' })
  performedBy: User;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('mes_quality_checks')
@Index(['workOrderId', 'checkType'])
@Index(['operationId', 'checkType'])
@Index(['organizationId', 'status'])
export class MESQualityCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  workOrderId: string;

  @ManyToOne(() => MESWorkOrder, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: MESWorkOrder;

  @Column({ type: 'uuid', nullable: true })
  operationId: string;

  @ManyToOne(() => MESWorkOrderOperation, { nullable: true })
  @JoinColumn({ name: 'operation_id' })
  operation: MESWorkOrderOperation;

  @Column({ type: 'enum', enum: QualityCheckType })
  checkType: QualityCheckType;

  @Column({ length: 255 })
  checkName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['pending', 'in_progress', 'passed', 'failed', 'waived'], default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  actualResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  measuredValues: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  inspectedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'inspected_by_id' })
  inspectedBy: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  inspectedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  nonconformances: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('mes_production_schedules')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'scheduledDate'])
export class MESProductionSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: Date })
  scheduledDate: Date;

  @Column({ type: 'enum', enum: ['draft', 'published', 'in_progress', 'completed', 'cancelled'], default: 'draft' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  scheduleData: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'timestamp with time zone', nullable: true })
  publishedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  publishedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'published_by_id' })
  publishedBy: User;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('mes_downtime_events')
@Index(['organizationId', 'resourceId'])
@Index(['organizationId', 'startTime'])
@Index(['reasonCode', 'category'])
export class MESDowntimeEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  resourceId: string;

  @ManyToOne(() => MESResource)
  @JoinColumn({ name: 'resource_id' })
  resource: MESResource;

  @Column({ type: 'uuid', nullable: true })
  workOrderId: string;

  @ManyToOne(() => MESWorkOrder, { nullable: true })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: MESWorkOrder;

  @Column({ type: 'uuid', nullable: true })
  operationId: string;

  @ManyToOne(() => MESWorkOrderOperation, { nullable: true })
  @JoinColumn({ name: 'operation_id' })
  operation: MESWorkOrderOperation;

  @Column({ length: 100 })
  reasonCode: string;

  @Column({ length: 255, nullable: true })
  reasonDescription: string;

  @Column({ type: 'enum', enum: ['planned', 'unplanned', 'changeover', 'maintenance', 'breakdown', 'setup', 'quality', 'material', 'other'] })
  category: string;

  @Column({ type: 'timestamp with time zone' })
  startTime: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  endTime: Date;

  @Column({ type: 'int', nullable: true })
  durationMinutes: number;

  @Column({ type: 'text', nullable: true })
  comments: string;

  @Column({ type: 'uuid', nullable: true })
  reportedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reported_by_id' })
  reportedBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('mes_oee_metrics')
@Index(['organizationId', 'resourceId', 'date'])
@Index(['organizationId', 'date'])
export class MESOEEMetrics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  resourceId: string;

  @ManyToOne(() => MESResource)
  @JoinColumn({ name: 'resource_id' })
  resource: MESResource;

  @Column({ type: Date })
  date: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  availability: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  performance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  oee: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  plannedProductionTime: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  actualProductionTime: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  idealRunRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  totalCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  goodCount: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  rejectCount: number;

  @Column({ type: 'jsonb', nullable: true })
  downtimeBreakdown: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
