import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Product } from '../../catalog/entities/product.entity';
import { WorkCenter } from './work-center.entity';
import { User } from '../../iam/entities/user.entity';

export enum RoutingStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  OBSOLETE = 'obsolete',
  PENDING_APPROVAL = 'pending_approval',
}

export enum RoutingType {
  STANDARD = 'standard',
  ALTERNATE = 'alternate',
  PROTOTYPE = 'prototype',
  REWORK = 'rework',
  DISASSEMBLY = 'disassembly',
}

@Entity('mfg_routings')
@Index(['organization_id', 'product_id', 'status'])
@Index(['organization_id', 'code'])
@Index(['organization_id', 'routing_type', 'status'])
export class Routing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RoutingType, default: RoutingType.STANDARD })
  routing_type: RoutingType;

  @Column({ type: 'enum', enum: RoutingStatus, default: RoutingStatus.DRAFT })
  status: RoutingStatus;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'int', default: 1 })
  revision: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  base_quantity: number;

  @Column({ type: 'varchar', length: 20, default: 'EA' })
  base_uom: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_setup_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_run_time_per_unit_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_lead_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  overhead_cost: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  effective_from: Date;

  @Column({ type: 'timestamp', nullable: true })
  effective_to: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => RoutingOperation, (op) => op.routing)
  operations: RoutingOperation[];

  // Computed properties
  get is_active(): boolean {
    const now = new Date();
    return this.status === RoutingStatus.ACTIVE &&
      (!this.effective_from || this.effective_from <= now) &&
      (!this.effective_to || this.effective_to >= now);
  }

  get total_operations(): number {
    return this.operations?.length || 0;
  }
}

@Entity('mfg_routing_operations')
@Index(['routing_id', 'sequence'])
@Index(['work_center_id'])
export class RoutingOperation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  routing_id: string;

  @ManyToOne(() => Routing, (r) => r.operations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'routing_id' })
  routing: Routing;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['SETUP', 'PROCESS', 'MOVE', 'WAIT', 'INSPECTION', 'REWORK'], default: 'PROCESS' })
  operation_type: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  work_center_id: string;

  @ManyToOne(() => WorkCenter, { nullable: true })
  @JoinColumn({ name: 'work_center_id' })
  work_center: WorkCenter;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  alternate_work_center_id: string;

  @ManyToOne(() => WorkCenter, { nullable: true })
  @JoinColumn({ name: 'alternate_work_center_id' })
  alternate_work_center: WorkCenter;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  setup_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  run_time_per_unit_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  queue_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  move_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  wait_time_minutes: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  labor_hours_per_unit: number;

  @Column({ type: 'int', default: 1 })
  crew_size: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  overhead_rate_per_hour: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  yield_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scrap_percentage: number;

  @Column({ type: 'boolean', default: false })
  is_critical: boolean;

  @Column({ type: 'boolean', default: false })
  is_milestone: boolean;

  @Column({ type: 'boolean', default: false })
  is_optional: boolean;

  @Column({ type: 'boolean', default: false })
  is_outsourced: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_id: string;

  @Column({ type: 'jsonb', nullable: true })
  setup_instructions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  process_instructions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  quality_requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tooling_requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => RoutingOperationResource, (res) => res.operation)
  resources: RoutingOperationResource[];

  get total_time_per_unit_minutes(): number {
    return this.setup_time_minutes + this.run_time_per_unit_minutes + this.queue_time_minutes + this.move_time_minutes + this.wait_time_minutes;
  }
}

@Entity('mfg_routing_operation_resources')
@Index(['operation_id', 'resource_type'])
export class RoutingOperationResource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  operation_id: string;

  @ManyToOne(() => RoutingOperation, (op) => op.resources)
  @JoinColumn({ name: 'operation_id' })
  operation: RoutingOperation;

  @Column({ type: 'enum', enum: ['TOOL', 'FIXTURE', 'GAGE', 'DOCUMENT', 'MATERIAL', 'SOFTWARE', 'CONSUMABLE'] })
  resource_type: string;

  @Column({ type: 'varchar', length: 255 })
  resource_name: string;

  @Column({ type: 'uuid', nullable: true })
  resource_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  specification: string;

  @Column({ type: 'boolean', default: true })
  is_required: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}