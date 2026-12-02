import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EWAY_BILL_STATUSES = [
  'draft',
  'generated',
  'cancelled',
  'expired',
] as const;
export type EwayBillStatus = (typeof EWAY_BILL_STATUSES)[number];

export const EWAY_BILL_TRANSPORT_MODES = [
  'road',
  'rail',
  'air',
  'ship',
] as const;
export type EwayBillTransportMode = (typeof EWAY_BILL_TRANSPORT_MODES)[number];

/** GST e-way bill portal transport-mode codes (Part B "transMode"). */
export const EWAY_TRANSPORT_MODE_CODES: Record<EwayBillTransportMode, number> = {
  road: 1,
  rail: 2,
  air: 3,
  ship: 4,
};

/**
 * Portal document-type codes accepted by the e-way bill API (Part B "docType"):
 * a tax invoice raised under either direction travels on an INV document;
 */
export const EWAY_DOC_TYPE_CODES: Record<'sales' | 'purchase', string> = {
  sales: 'INV',
  purchase: 'INV',
};

@Entity('compliance_eway_bills')
@Check(
  'CHK_compliance_eway_bill_status',
  "status IN ('draft','generated','cancelled','expired')",
)
@Check(
  'CHK_compliance_eway_bill_mode',
  "transport_mode IN ('road','rail','air','ship')",
)
@Index('UQ_compliance_ewb_number', ['organization_id', 'ewb_number'], {
  unique: true,
})
@Index('IDX_compliance_ewb_org_status', [
  'organization_id',
  'status',
  'generated_at',
])
export class EwayBill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  ewb_number: string;

  @Column({ type: 'uuid', nullable: true })
  tax_invoice_id: string | null;

  @Column({ type: 'varchar', length: 24, default: 'generated' })
  status: EwayBillStatus;

  @Column({ length: 200, default: '' })
  from_location: string;

  @Column({ length: 15, nullable: true })
  from_gstin: string | null;

  @Column({ length: 200, default: '' })
  to_location: string;

  @Column({ length: 15, nullable: true })
  to_gstin: string | null;

  @Column({ type: 'integer', default: 0 })
  distance_km: number;

  @Column({ type: 'varchar', length: 10, default: 'road' })
  transport_mode: EwayBillTransportMode;

  @Column({ length: 200, default: '' })
  transporter_name: string;

  @Column({ length: 15, nullable: true })
  transporter_gstin: string | null;

  @Column({ length: 40, nullable: true })
  vehicle_number: string | null;

  @Column({ length: 80, default: '' })
  document_number: string;

  @Column({ type: Date })
  document_date: string;

  @Column({ nullable: true })
  generated_at: Date | null;

  /**
   * Validity rule from Rule 138(3) of the CGST Rules: an e-way bill is valid
   * for one day plus one additional day for every 100 km (or part thereof) of
   * the declared distance. The service computes this with
   * `ewayBillValidityDays(distance_km)` and persists the resulting timestamp;
   */
  @Column({ nullable: true })
  valid_until: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  payload: Record<string, any> | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
