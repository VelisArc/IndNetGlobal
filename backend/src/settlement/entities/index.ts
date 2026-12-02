import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SettlementStatus = 'draft' | 'approved' | 'paid' | 'voided';
export type AdjustmentType = 'refund' | 'chargeback' | 'bonus' | 'penalty' | 'correction';
export type PayoutStatus = 'scheduled' | 'processing' | 'paid' | 'failed';
export type PayoutMethod = 'bank' | 'wallet' | 'cheque';

/** A seller settlement for a period, with control totals and a payable. */
@Entity('settlements')
@Index(['organizationId'])
@Index(['organizationId', 'sellerRef'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'period'])
export class Settlement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ name: 'seller_ref', length: 120 })
  sellerRef!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'gross_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  grossAmount!: number;

  @Column({ name: 'commission_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  commissionAmount!: number;

  @Column({ name: 'adjustment_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  adjustmentAmount!: number;

  @Column({ name: 'net_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  netAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: SettlementStatus;

  @Column({ name: 'approved_at', type: Date, nullable: true })
  approvedAt?: Date | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One order-level line within a settlement. */
@Entity('settlement_lines')
@Index(['organizationId'])
@Index(['organizationId', 'settlementId'])
export class SettlementLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'settlement_id', type: 'uuid' })
  settlementId!: string;

  @Column({ name: 'line_no' })
  lineNo!: number;

  @Column({ name: 'order_ref', length: 120 })
  orderRef!: string;

  @Column({ name: 'gross_amount', type: 'decimal', precision: 18, scale: 2 })
  grossAmount!: number;

  @Column({ name: 'commission_rate_pct', type: 'decimal', precision: 7, scale: 4 })
  commissionRatePct!: number;

  @Column({ name: 'commission_amount', type: 'decimal', precision: 18, scale: 2 })
  commissionAmount!: number;

  @Column({ name: 'net_amount', type: 'decimal', precision: 18, scale: 2 })
  netAmount!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A signed adjustment applied to a settlement. */
@Entity('settlement_adjustments')
@Index(['organizationId'])
@Index(['organizationId', 'settlementId'])
export class SettlementAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'settlement_id', type: 'uuid' })
  settlementId!: string;

  @Column({ type: 'varchar', length: 20 })
  type!: AdjustmentType;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ length: 200 })
  reason!: string;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A payout instruction generated from an approved settlement. */
@Entity('payouts')
@Index(['organizationId'])
@Index(['organizationId', 'settlementId'])
@Index(['organizationId', 'status'])
export class Payout {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'settlement_id', type: 'uuid' })
  settlementId!: string;

  @Column({ name: 'seller_ref', length: 120 })
  sellerRef!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'bank' })
  method!: PayoutMethod;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status!: PayoutStatus;

  @Column({ length: 120, nullable: true })
  reference?: string | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @Column({ name: 'failure_reason', length: 300, nullable: true })
  failureReason?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only settlement timeline. */
@Entity('settlement_events')
@Index(['organizationId'])
@Index(['organizationId', 'settlementId'])
export class SettlementEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'settlement_id', type: 'uuid' })
  settlementId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}