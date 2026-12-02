import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RFX_TYPES = ['rfq', 'rfp', 'rfi'] as const;
export type RfxType = (typeof RFX_TYPES)[number];

export const RFX_STATUSES = [
  'draft',
  'published',
  'evaluating',
  'awarded',
  'cancelled',
] as const;
export type RfxStatus = (typeof RFX_STATUSES)[number];

export interface RfxLineItem {
  sku: string;
  component_name: string;
  specification: string;
  quantity: number;
  unit: string;
  target_unit_price: number;
}

export interface RfxEvaluationWeights {
  price: number;
  lead_time: number;
  quality: number;
  terms: number;
}

export interface RfxInvitedSupplier {
  supplier_id?: string | null;
  supplier_name: string;
  email?: string;
}

@Entity('sourcing_rfx')
@Check('CHK_sourcing_rfx_type', "type IN ('rfq','rfp','rfi')")
@Check(
  'CHK_sourcing_rfx_status',
  "status IN ('draft','published','evaluating','awarded','cancelled')",
)
@Index('UQ_sourcing_rfx_number', ['organization_id', 'rfx_number'], {
  unique: true,
})
@Index('IDX_sourcing_rfx_org_status', ['organization_id', 'status', 'created_at'])
export class SourcingRfx {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  rfx_number: string;

  @Column({ length: 240 })
  title: string;

  @Column({ type: 'varchar', length: 10, default: 'rfq' })
  type: RfxType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: RfxStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  submission_deadline: string | null;

  @Column({ length: 200, default: '' })
  delivery_location: string;

  @Column({ length: 120, default: 'Net 30' })
  payment_terms: string;

  @Column({ length: 40, default: 'DAP' })
  incoterms: string;

  @Column({
    type: 'simple-json',
    default: '{"price":50,"lead_time":25,"quality":15,"terms":10}',
  })
  evaluation_weights: RfxEvaluationWeights;

  @Column({ type: 'simple-json', default: '[]' })
  items: RfxLineItem[];

  @Column({ type: 'simple-json', default: '[]' })
  invited_suppliers: RfxInvitedSupplier[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  awarded_bid_id: string | null;

  @Column('uuid', { nullable: true })
  awarded_po_id: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ nullable: true })
  published_at: Date | null;

  @Column({ nullable: true })
  awarded_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
