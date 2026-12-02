import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/* ------------------------------------------------------------------ */
/* GST state code registry (GST state codes / State code as per GSTIN) */
/* ------------------------------------------------------------------ */

export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

/** Characters that carry place value in the GSTIN checksum alphabet. */
const CHECKSUM_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Standard GSTIN checksum: the 15th character is derived from the first
 * fourteen using alternating weights 1,2 over the base-36 alphabet;
 */
export function gstinChecksumDigit(first14: string): string {
  if (!/^[0-9A-Z]{14}$/.test(first14)) return '';
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = CHECKSUM_ALPHABET.indexOf(first14[i]);
    const weighted = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(weighted / 36) + (weighted % 36);
  }
  return CHECKSUM_ALPHABET[(36 - (sum % 36)) % 36];
}

export interface GstinCheckResult {
  valid: boolean;
  checksum_valid: boolean;
  state_code: string;
  state_name: string;
  pan: string;
  entity_code: string;
  message: string;
}

export function inspectGstin(rawGstin: unknown): GstinCheckResult {
  const gstin = String(rawGstin ?? '')
    .trim()
    .toUpperCase();
  const base = {
    valid: false,
    checksum_valid: false,
    state_code: '',
    state_name: '',
    pan: '',
    entity_code: '',
    message: '',
  };
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}Z[A-Z0-9]{1}$/.test(gstin)) {
    return { ...base, message: 'GSTIN must be 15 characters in GSTIN format' };
  }
  const stateCode = gstin.slice(0, 2);
  const stateName = GST_STATE_CODES[stateCode] ?? '';
  const expected = gstinChecksumDigit(gstin.slice(0, 14));
  const checksumValid = expected === gstin[14];
  return {
    valid: checksumValid && Boolean(stateName),
    checksum_valid: checksumValid,
    state_code: stateCode,
    state_name: stateName,
    pan: gstin.slice(2, 12),
    entity_code: gstin.slice(12, 14),
    message: checksumValid ? '' : 'GSTIN checksum digit does not match',
  };
}

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

export const GST_REGISTRATION_TYPES = [
  'regular',
  'composition',
  'sez',
  'un',
  'deemed',
] as const;
export type GstRegistrationType = (typeof GST_REGISTRATION_TYPES)[number];

export const GST_EINVOICE_STATUSES = [
  'generated',
  'cancelled',
  'error',
] as const;
export type GstEinvoiceStatus = (typeof GST_EINVOICE_STATUSES)[number];

export const GST_EWAY_STATUSES = [
  'active',
  'cancelled',
  'extended',
] as const;
export type GstEwayStatus = (typeof GST_EWAY_STATUSES)[number];

export const GST_TDS_TCS_SECTIONS = [
  '194q',
  '194r',
  '194o',
  '206c_1h',
  '206c_1g',
  'other',
] as const;
export type GstTdsTcsSection = (typeof GST_TDS_TCS_SECTIONS)[number];

/**
 * Per-organization GST registration and e-invoicing configuration. One row
 * per workspace keeps the tax engine deterministic: every invoice tax line
 * is derived from the seller/buyer state pair and the HSN rate tables;
 */
@Entity('gst_tax_profiles')
@Index('UQ_gst_tax_profile_org', ['organization_id'], { unique: true })
export class GstTaxProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 15 })
  gstin: string;

  @Column({ length: 200, default: '' })
  legal_name: string;

  @Column({ length: 200, default: '' })
  trade_name: string;

  @Column({ length: 2, default: '27' })
  state_code: string;

  @Column({ type: 'varchar', length: 24, default: 'regular' })
  registration_type: GstRegistrationType;

  @Column({ type: 'text', default: '' })
  address: string;

  @Column({ length: 10, default: '' })
  pincode: string;

  @Column({ default: false })
  e_invoice_enabled: boolean;

  @Column({ default: true })
  e_way_enabled: boolean;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 50000 })
  e_way_threshold: number;

  @Column({ length: 100, default: '' })
  contact_phone: string;

  @Column({ length: 150, default: '' })
  contact_email: string;

  @Column({ type: Date, nullable: true })
  verified_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * IRN registry. The IRN is a SHA-256 hash over the NIC e-invoice JSON
 * payload, so it is stable and verifiable offline; the government IRP
 * handshake can be layered on top later without schema changes;
 */
@Entity('gst_einvoices')
@Index('UQ_gst_einvoice_invoice', ['organization_id', 'invoice_id'], {
  unique: true,
})
@Index('UQ_gst_einvoice_irn', ['organization_id', 'irn'], { unique: true })
@Index('IDX_gst_einvoice_org_status', ['organization_id', 'status', 'created_at'])
export class GstEInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true, type: 'uuid' })
  invoice_id: string | null;

  @Column({ length: 60 })
  invoice_number: string;

  @Column({ type: Date })
  invoice_date: string;

  @Column({ length: 64 })
  irn: string;

  @Column({ type: 'varchar', length: 24, default: 'generated' })
  status: GstEinvoiceStatus;

  @Column({ length: 20, default: '' })
  ack_no: string;

  @Column({ type: Date, nullable: true })
  ack_date: Date | null;

  @Column({ type: 'numeric', precision: 15, scale: 2, default: 0 })
  total_taxable_value: number;

  @Column({ type: 'numeric', precision: 15, scale: 2, default: 0 })
  total_invoice_value: number;

  @Column({ length: 4000, default: '' })
  signed_qr: string;

  @Column({ type: 'text', default: '' })
  payload_json: string;

  @Column({ type: 'text', default: '' })
  cancel_reason: string;

  @Column({ type: Date, nullable: true })
  cancelled_at: Date | null;

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * e-Way Bill register. Validity follows the rules-based window computed
 * from the declared travel distance;
 */
@Entity('gst_eway_bills')
@Index('UQ_gst_eway_invoice', ['organization_id', 'invoice_id'], {
  unique: true,
})
export class GstEwayBill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true, type: 'uuid' })
  invoice_id: string | null;

  @Column({ nullable: true, type: 'uuid' })
  e_invoice_id: string | null;

  @Column({ length: 60 })
  invoice_number: string;

  @Column({ length: 20 })
  ewb_number: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: GstEwayStatus;

  @Column({ length: 15, default: '' })
  supply_type: string;

  @Column({ length: 15, default: 'road' })
  transport_mode: string;

  @Column({ length: 20, default: '' })
  document_number: string;

  @Column({ type: Date })
  document_date: string;

  @Column({ length: 20, default: '' })
  vehicle_number: string;

  @Column({ length: 200, default: '' })
  transporter_name: string;

  @Column({ length: 15, default: '' })
  transporter_gstin: string;

  @Column({ length: 15, default: '' })
  from_pincode: string;

  @Column({ length: 15, default: '' })
  to_pincode: string;

  @Column({ type: 'int', default: 0 })
  distance_km: number;

  @Column({ type: Date })
  valid_upto: string;

  @Column({ type: 'int', default: 0 })
  extension_days: number;

  @Column({ type: 'numeric', precision: 15, scale: 2, default: 0 })
  total_invoice_value: number;

  @Column({ length: 600, default: '' })
  cancel_reason_extend_note: string;

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * TDS / TCS deduction ledger for statutory registers and returns;
 */
@Entity('gst_tds_tcs_entries')
export class GstTdsTcsEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 24 })
  section: GstTdsTcsSection;

  @Column({ length: 10 })
  kind: string; // tds | tcs

  @Column({ type: Date })
  entry_date: string;

  @Column({ length: 200 })
  party_name: string;

  @Column({ length: 15, default: '' })
  party_gstin: string;

  @Column({ type: 'numeric', precision: 15, scale: 2, default: 0 })
  taxable_value: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  rate_percent: number;

  @Column({ type: 'numeric', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 200, default: '' })
  invoice_reference: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ nullable: true, type: 'uuid' })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
