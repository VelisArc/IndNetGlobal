import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SupplierInvoice } from './supplier-invoice.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { InboundPlan } from '../../inbound/entities/inbound.entity';

export const MatchStatus = {
  MATCHED: 'matched',
  EXCEPTION: 'exception',
} as const;
export type MatchStatus = (typeof MatchStatus)[keyof typeof MatchStatus];

export const ExceptionReason = {
  QUANTITY_OVER_BILLED: 'quantity_over_billed',
  QUANTITY_UNDER_RECEIVED: 'quantity_under_received',
  PRICE_VARIANCE: 'price_variance',
  AMOUNT_VARIANCE: 'amount_variance',
  NO_PO: 'no_po',
  NO_RECEIPT: 'no_receipt',
  DUPLICATE_INVOICE_NUMBER: 'duplicate_invoice_number',
} as const;
export type ExceptionReason = (typeof ExceptionReason)[keyof typeof ExceptionReason];

@Entity('p2p_three_way_matches')
@Index(['organizationId'])
@Index(['invoiceId'])
@Index(['poId'])
@Index(['receiptId'])
@Index(['matchStatus'])
export class P2PMatch {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'invoice_id' })
  invoiceId!: string;

  @ManyToOne(() => SupplierInvoice)
  @JoinColumn({ name: 'invoice_id' })
  invoice!: SupplierInvoice;

  @Column({ name: 'po_id', nullable: true })
  poId?: string | null;

  @ManyToOne(() => PurchaseOrder)
  @JoinColumn({ name: 'po_id' })
  purchaseOrder?: PurchaseOrder | null;

  @Column({ name: 'receipt_id', nullable: true })
  receiptId?: string | null;

  @ManyToOne(() => InboundPlan)
  @JoinColumn({ name: 'receipt_id' })
  receipt?: InboundPlan | null;

  @Column('decimal', { precision: 12, scale: 4, name: 'po_quantity' })
  poQuantity!: number;

  @Column('decimal', { precision: 12, scale: 4, name: 'received_quantity' })
  receivedQuantity!: number;

  @Column('decimal', { precision: 12, scale: 4, name: 'invoiced_quantity' })
  invoicedQuantity!: number;

  @Column('decimal', { precision: 12, scale: 2, name: 'po_unit_price' })
  poUnitPrice!: number;

  @Column('decimal', { precision: 12, scale: 2, name: 'invoiced_unit_price' })
  invoicedUnitPrice!: number;

  @Column('decimal', { precision: 15, scale: 2, name: 'po_amount' })
  poAmount!: number;

  @Column('decimal', { precision: 15, scale: 2, name: 'invoiced_amount' })
  invoicedAmount!: number;

  @Column('decimal', { precision: 15, scale: 2, name: 'quantity_variance' })
  quantityVariance!: number;

  @Column('decimal', { precision: 15, scale: 2, name: 'price_variance' })
  priceVariance!: number;

  @Column('decimal', { precision: 15, scale: 2, name: 'amount_variance' })
  amountVariance!: number;

  @Column({
    type: 'simple-enum',
    enum: ['matched', 'exception'],
  })
  matchStatus!: MatchStatus;

  @Column({ name: 'exception_reasons', type: 'simple-json', nullable: true })
  exceptionReasons?: ExceptionReason[] | null;

  @Column({ name: 'tolerance_used', type: 'simple-json', nullable: true })
  toleranceUsed?: {
    quantityTolerancePct: number;
    priceTolerancePct: number;
    amountTolerance: number;
  } | null;

  @Column({ name: 'resolved_by', length: 100, nullable: true })
  resolvedBy?: string | null;

  @Column({ name: 'resolved_at', type: Date, nullable: true })
  resolvedAt?: Date | null;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
