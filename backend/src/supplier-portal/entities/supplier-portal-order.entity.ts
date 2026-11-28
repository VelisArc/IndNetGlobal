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
import { SupplierPortalUser } from './supplier-portal-user.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Supplier } from '../../srm/entities/supplier.entity';
import { SupplierPortalOrderLine } from './supplier-portal-order-line.entity';
import { User } from '../../iam/entities/user.entity';

export enum PortalOrderStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  CONFIRMED = 'confirmed',
  IN_PRODUCTION = 'in_production',
  READY_TO_SHIP = 'ready_to_ship',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  PARTIALLY_DELIVERED = 'partially_delivered',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
  BACKORDERED = 'backordered',
}

export enum PortalOrderPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
  CRITICAL = 'critical',
}

@Entity('supplier_portal_orders')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['orderNumber'], { unique: true })
@Index(['requestedDeliveryDate'])
@Index(['confirmedDeliveryDate'])
export class SupplierPortalOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  orderNumber: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  externalOrderNumber: string;

  @Column({ type: 'enum', enum: PortalOrderStatus, default: PortalOrderStatus.DRAFT })
  status: PortalOrderStatus;

  @Column({ type: 'enum', enum: PortalOrderPriority, default: PortalOrderPriority.NORMAL })
  priority: PortalOrderPriority;

  @Column({ type: 'date', nullable: true })
  orderDate: Date;

  @Column({ type: 'date', nullable: true })
  requestedDeliveryDate: Date;

  @Column({ type: 'date', nullable: true })
  confirmedDeliveryDate: Date;

  @Column({ type: 'date', nullable: true })
  actualDeliveryDate: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'text', nullable: true })
  supplierNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  shippingAddress: {
    name: string;
    company: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    phone?: string;
    email?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  billingAddress: {
    name: string;
    company: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    taxId?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  paymentTerms: {
    type: 'net_30' | 'net_45' | 'net_60' | 'net_90' | 'cod' | 'prepaid' | 'letter_of_credit';
    netDays?: number;
    discountPercentage?: number;
    discountDays?: number;
    currency: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  totals: {
    subtotal: number;
    tax: number;
    shipping: number;
    discount: number;
    total: number;
    currency: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    source?: 'portal' | 'edi' | 'api' | 'email' | 'manual';
    ediTransactionId?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => SupplierPortalUser, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acknowledged_by_id' })
  acknowledgedBy: SupplierPortalUser;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Supplier, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => SupplierPortalOrderLine, (line) => line.order)
  lines: SupplierPortalOrderLine[];
}
