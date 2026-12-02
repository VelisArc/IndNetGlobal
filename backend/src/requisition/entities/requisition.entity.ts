import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export type RequisitionStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'converted'
  | 'cancelled';

export type RequisitionPriority = 'low' | 'normal' | 'high' | 'urgent';

export type RequisitionItemStatus = 'pending' | 'ordered' | 'cancelled';

/**
 * A purchase requisition is the internal demand signal that starts the
 * procure-to-pay flow: a requester asks for goods/services, an independent
 * approver reviews it, and an approved requisition is converted into a
 * traceable purchase order.
 */
@Entity('purchase_requisitions')
@Index(['organization_id', 'status', 'created_at'])
@Index(['organization_id', 'requester_id'])
@Index(['organization_id', 'pr_number'], { unique: true })
export class PurchaseRequisition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 40 })
  pr_number: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  requester_id: string;

  @Column({ length: 200, nullable: true })
  requester_name: string;

  @Column({ length: 100, nullable: true })
  department: string;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: RequisitionPriority;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RequisitionStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  estimated_total: number;

  @Column({ type: Date, nullable: true })
  needed_by: string;

  @Column({ length: 100, nullable: true })
  suggested_supplier_id: string;

  @Column({ length: 300, nullable: true })
  suggested_supplier_name: string;

  @Column({ type: 'uuid', nullable: true })
  purchase_order_id: string;

  @Column({ type: Date, nullable: true })
  submitted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_note: string;

  @Column({ type: Date, nullable: true })
  converted_at: Date;

  @Column({ type: 'uuid', nullable: true })
  converted_by: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @OneToMany(() => PurchaseRequisitionItem, (item) => item.requisition, {
    cascade: true,
  })
  items: PurchaseRequisitionItem[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('purchase_requisition_items')
@Index(['requisition_id'])
export class PurchaseRequisitionItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  requisition_id: string;

  @Column({ length: 300 })
  description: string;

  @Column({ length: 100, nullable: true })
  sku: string;

  @Column('decimal', { precision: 15, scale: 4 })
  quantity: number;

  @Column({ length: 30, nullable: true })
  unit: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  estimated_unit_price: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  estimated_total: number;

  @Column({ type: Date, nullable: true })
  needed_by: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: RequisitionItemStatus;

  @Column({ type: 'uuid', nullable: true })
  purchase_order_item_id: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @ManyToOne(() => PurchaseRequisition, (req) => req.items, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'requisition_id' })
  requisition: PurchaseRequisition;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
