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
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { InventoryItem } from '../../inventory/entities';
import { InspectionLine } from './inspection-line.entity';
import { NonConformance } from './non-conformance.entity';

export enum InspectionType {
  INCOMING = 'incoming',
  IN_PROCESS = 'in_process',
  FINAL = 'final',
  FIRST_ARTICLE = 'first_article',
  SUPPLIER_AUDIT = 'supplier_audit',
  CUSTOMER_RETURN = 'customer_return',
  RANDOM = 'random',
  CALIBRATION = 'calibration',
}

export enum InspectionStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum InspectionResult {
  PASS = 'pass',
  FAIL = 'fail',
  CONDITIONAL_PASS = 'conditional_pass',
  PENDING = 'pending',
}

@Entity('inspections')
@Index(['organization_id', 'inspection_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'purchase_order_id'])
@Index(['organization_id', 'inspector_id'])
@Index(['organization_id', 'scheduled_date'])
export class Inspection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  inspection_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: InspectionType,
  })
  type: InspectionType;

  @Column({
    type: 'enum',
    enum: InspectionStatus,
    default: InspectionStatus.PLANNED,
  })
  status: InspectionStatus;

  @Column({
    type: 'enum',
    enum: InspectionResult,
    default: InspectionResult.PENDING,
  })
  result: InspectionResult;

  @Column({ type: 'date', nullable: true })
  @Index()
  scheduled_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { nullable: true })
  @JoinColumn({ name: 'purchase_order_id' })
  purchase_order: PurchaseOrder;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inventory_item_id: string;

  @ManyToOne(() => InventoryItem, { nullable: true })
  @JoinColumn({ name: 'inventory_item_id' })
  inventory_item: InventoryItem;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lot_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'int', default: 1 })
  quantity_inspected: number;

  @Column({ type: 'int', default: 0 })
  quantity_passed: number;

  @Column({ type: 'int', default: 0 })
  quantity_failed: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  inspector_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'inspector_id' })
  inspector: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  internal_notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => InspectionLine, (line) => line.inspection)
  lines: InspectionLine[];

  @OneToMany(() => NonConformance, (nc) => nc.inspection)
  non_conformances: NonConformance[];

  // Computed properties
  get pass_rate(): number {
    if (this.quantity_inspected === 0) return 0;
    return (this.quantity_passed / this.quantity_inspected) * 100;
  }

  get fail_rate(): number {
    if (this.quantity_inspected === 0) return 0;
    return (this.quantity_failed / this.quantity_inspected) * 100;
  }

  get is_completed(): boolean {
    return this.status === InspectionStatus.COMPLETED || this.status === InspectionStatus.FAILED;
  }
}