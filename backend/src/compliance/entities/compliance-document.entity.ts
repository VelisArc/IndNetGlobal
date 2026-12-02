import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const COMPLIANCE_DOC_TYPES = [
  'e_invoice',
  'credit_note',
  'debit_note',
  'e_way_bill',
  'bill_of_entry',
] as const;
export type ComplianceDocType = (typeof COMPLIANCE_DOC_TYPES)[number];

export const COMPLIANCE_DOC_STATUSES = [
  'draft',
  'generated',
  'cancelled',
  'failed',
] as const;
export type ComplianceDocStatus = (typeof COMPLIANCE_DOC_STATUSES)[number];

/**
 * Locally generated compliance artifact;
 *
 * IMPORTANT SCOPE: this ledger stores the payloads, references, integrity
 * digests and validity dates produced by the workspace. Registration numbers
 * (IRN, EWB number, ACK numbers) are NOT issued here — those come from the
 * GST System / e-way bill portal. Fields exist so registered references can be
 * recorded and reconciled, but the platform itself never claims to be a
 * registered GSP;
 */
@Entity('compliance_documents')
@Check(
  'CHK_compliance_doc_type',
  "doc_type IN ('e_invoice','credit_note','debit_note','e_way_bill','bill_of_entry')",
)
@Check(
  'CHK_compliance_doc_status',
  "doc_type IS NOT NULL AND status IN ('draft','generated','cancelled','failed')",
)
@Index('UQ_compliance_doc_ref', ['organization_id', 'doc_reference'], { unique: true })
@Index('IDX_compliance_docs_org_type', ['organization_id', 'doc_type', 'status', 'created_at'])
export class ComplianceDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 40 })
  doc_type: ComplianceDocType;

  @Column({ length: 80 })
  doc_reference: string;

  @Column({ type: 'varchar', length: 30, default: 'generated' })
  status: ComplianceDocStatus;

  @Column('uuid', { nullable: true })
  invoice_id: string | null;

  @Column({ length: 100, default: '' })
  invoice_number: string;

  @Column('uuid', { nullable: true })
  consignment_id: string | null;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  /** Customer/recipient GSTIN recorded for the document. */
  @Column({ length: 20, default: '' })
  recipient_gstin: string;

  @Column({ length: 200, default: '' })
  recipient_name: string;

  @Column({ length: 5, default: '' })
  place_of_supply_code: string;

  @Column({ length: 100, default: '' })
  place_of_supply_name: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  taxable_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  cgst_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  sgst_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  igst_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  cess_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  document_total: number;

  /** SHA-256 digest of the locally generated payload (integrity, not a NIC IRN). */
  @Column({ length: 64, default: '' })
  payload_digest: string;

  @Column({ type: 'text', default: '' })
  payload_json: string;

  /** Reference returned by the GST portal after registration. */
  @Column({ length: 100, default: '' })
  registered_irn: string;

  @Column({ length: 100, default: '' })
  ack_number: string;

  @Column({ type: Date, nullable: true })
  ack_date: Date | null;

  @Column({ type: 'text', default: '' })
  signed_qr_code: string;

  @Column({ type: Date, nullable: true })
  cancellation_date: Date | null;

  @Column({ length: 300, default: '' })
  cancellation_reason: string;

  @Column({ type: Date, nullable: true })
  valid_from: Date | null;

  @Column({ type: Date, nullable: true })
  valid_until: Date | null;

  @Column({ length: 100, default: '' })
  registered_ewb_number: string;

  @Column({ type: 'int', default: 0 })
  distance_km: number;

  @Column({ length: 120, default: '' })
  transport_doc_number: string;

  @Column({ length: 120, default: '' })
  vehicle_number: string;

  @Column({ length: 200, default: '' })
  transporter_name: string;

  @Column({ length: 500, default: '' })
  error_message: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  creator_name: string;

  @CreateDateColumn()
  created_at: Date;
}
