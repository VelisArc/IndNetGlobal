import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SupplierPortalOrder } from './supplier-portal-order.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum OrderLineStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  IN_PRODUCTION = 'in_production',
  READY_TO_SHIP = 'ready_to_ship',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  PARTIALLY_DELIVERED = 'partially_delivered',
  CANCELLED = 'cancelled',
  BACKORDERED = 'backordered',
}

@Entity('supplier_portal_order_lines')
@Index(['orderId', 'status'])
@Index(['productId'])
@Index(['organizationId', 'status'])
export class SupplierPortalOrderLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  lineNumber: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  productId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  productSku: string;

  @Column({ type: 'varchar', length: 255 })
  productName: string;

  @Column({ type: 'text', nullable: true })
  productDescription: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unitOfMeasure: string;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  orderedQuantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  confirmedQuantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  shippedQuantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  deliveredQuantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  backorderedQuantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  unitPrice: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discountPercentage: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  lineTotal: number;

  @Column({ type: 'enum', enum: OrderLineStatus, default: OrderLineStatus.PENDING })
  status: OrderLineStatus;

  @Column({ type: 'date', nullable: true })
  requestedDeliveryDate: Date;

  @Column({ type: 'date', nullable: true })
  confirmedDeliveryDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => SupplierPortalOrder, (order) => order.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: SupplierPortalOrder;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}