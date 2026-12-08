import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ConsignmentAgreementStatus =
  | 'draft'
  | 'active'
  | 'suspended'
  | 'expired'
  | 'terminated';
export type ConsignmentStockStatus =
  | 'on_hand'
  | 'consumed'
  | 'returned'
  | 'damaged';
export type ConsignmentSettlementStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'paid'
  | 'voided';

/**
 * A consignment agreement between an organisation (consignee) and a supplier
 * (consignor): the supplier retains title to stock until it is consumed.
 */
@Entity('consignment_agreement')
@Index('IDX_consignment_agreement_org_status', ['organization_id', 'status'])
@Index('IDX_consignment_agreement_org_supplier', ['organization_id', 'supplier_id'])
@Index('UQ_consignment_agreement_code', ['organization_id', 'agreement_code'], {
  unique: true,
})
export class ConsignmentAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  agreement_code: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string | null;

  @Column({ length: 100, nullable: true })
  supplier_name: string | null;

  @Column({ length: 20, default: 'draft' })
  status: ConsignmentAgreementStatus;

  @Column({ type: 'text', default: '' })
  terms: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  min_stock_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  reorder_trigger_value: number;

  @Column({ type: Date, nullable: true })
  effective_from: Date | null;

  @Column({ type: Date, nullable: true })
  effective_to: Date | null;

  @Column({ type: Date, nullable: true })
  signed_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Consignment stock held at a location. Title remains with the supplier
 * until a consumption event transfers ownership.
 */
@Entity('consignment_stock')
@Index('IDX_consignment_stock_org_status', ['organization_id', 'status'])
@Index('IDX_consignment_stock_org_sku', ['organization_id', 'sku'])
@Index('IDX_consignment_stock_agreement', ['agreement_id'])
export class ConsignmentStock {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  agreement_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 200, nullable: true })
  sku_name: string | null;

  @Column({ length: 100, nullable: true })
  location: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  min_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  reorder_quantity: number;

  @Column({ length: 20, default: 'on_hand' })
  status: ConsignmentStockStatus;

  @Column({ type: Date, nullable: true })
  received_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A consumption event: consignment stock is used/sold and ownership transfers
 * to the consignee, triggering a settlement line.
 */
@Entity('consignment_consumption')
@Index('IDX_consignment_consumption_org_date', ['organization_id', 'consumed_at'])
@Index('IDX_consignment_consumption_stock', ['consignment_stock_id'])
export class ConsignmentConsumption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  consignment_stock_id: string;

  @Column({ length: 100, nullable: true })
  sku: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_rate: number;

  @Column({ type: Date, nullable: true })
  consumed_at: Date | null;

  @Column({ type: 'text', default: '' })
  reference: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'boolean', default: false })
  settled: boolean;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A settlement invoice covering consumed consignment stock over a period.
 */
@Entity('consignment_settlement')
@Index('IDX_consignment_settlement_org_status', ['organization_id', 'status'])
@Index('IDX_consignment_settlement_org_period', ['organization_id', 'period_start', 'period_end'])
@Index('UQ_consignment_settlement_code', ['organization_id', 'settlement_code'], {
  unique: true,
})
export class ConsignmentSettlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  settlement_code: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string | null;

  @Column({ length: 20, default: 'draft' })
  status: ConsignmentSettlementStatus;

  @Column({ type: Date, nullable: true })
  period_start: Date | null;

  @Column({ type: Date, nullable: true })
  period_end: Date | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  consumed_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  gross_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net_amount: number;

  @Column({ type: 'int', default: 0 })
  line_count: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ type: Date, nullable: true })
  paid_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
