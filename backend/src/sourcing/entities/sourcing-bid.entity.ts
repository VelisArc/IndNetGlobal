import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BID_STATUSES = [
  'submitted',
  'shortlisted',
  'awarded',
  'rejected',
] as const;
export type BidStatus = (typeof BID_STATUSES)[number];

export interface SourcingBidLineItem {
  sku: string;
  component_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  lead_time_days: number;
  notes?: string;
}

@Entity('sourcing_bids')
@Check('CHK_sourcing_bid_total', 'total_amount > 0')
@Check('CHK_sourcing_bid_lead', 'lead_time_days >= 0')
@Check(
  'CHK_sourcing_bid_status',
  "status IN ('submitted','shortlisted','awarded','rejected')",
)
@Index('IDX_sourcing_bid_rfx', ['organization_id', 'rfx_id', 'weighted_score'])
export class SourcingBid {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  rfx_id: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300 })
  supplier_name: string;

  @Column({ type: 'varchar', length: 24, default: 'submitted' })
  status: BidStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 15, scale: 2 })
  total_amount: number;

  @Column({ type: 'int', default: 14 })
  lead_time_days: number;

  @Column({ type: 'int', default: 30 })
  validity_days: number;

  @Column({ length: 120, default: 'Net 30' })
  payment_terms: string;

  @Column({ type: 'int', default: 12 })
  warranty_months: number;

  @Column('decimal', { precision: 5, scale: 2, default: 80 })
  quality_score: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  price_score: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  delivery_score: number;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  weighted_score: number;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: SourcingBidLineItem[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  submitted_by: string | null;

  @Column({ default: () => 'CURRENT_TIMESTAMP' })
  submitted_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
