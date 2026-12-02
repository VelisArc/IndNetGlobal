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
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';

export enum ChangeOrderStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  APPLIED = 'applied',
  CANCELLED = 'cancelled',
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

@Entity('po_change_orders')
@Index(['organizationId', 'status', 'createdAt'])
@Index(['purchaseOrderId', 'changeNumber'], { unique: true })
export class PoChangeOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  purchaseOrderId: string;

  @Column({ type: 'int', default: 1 })
  changeNumber: number;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({
    type: 'simple-enum',
    enum: ChangeOrderStatus,
    default: ChangeOrderStatus.DRAFT,
  })
  status: ChangeOrderStatus;

  @Column({ type: 'simple-json', default: '[]' })
  changes: FieldChange[];

  @Column({ type: 'numeric', precision: 18, scale: 2, default: 0 })
  valueDelta: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  requestedBy: string;

  @Column({ type: 'uuid', nullable: true })
  approvedBy: string;

  @Column({ type: Date, nullable: true })
  submittedAt: Date;

  @Column({ type: Date, nullable: true })
  decidedAt: Date;

  @Column({ type: Date, nullable: true })
  appliedAt: Date;

  @Column({ type: 'text', nullable: true })
  decisionNote: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => PurchaseOrder, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'purchaseOrderId' })
  purchaseOrder: PurchaseOrder;
}
