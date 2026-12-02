import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DOCUMENT_VAULT_TYPES = [
  'certificate',
  'license',
  'agreement',
  'insurance_policy',
  'audit_report',
  'tax_filing',
  'inspection_report',
  'msds',
  'warranty',
  'permit',
  'registration',
  'other',
] as const;
export type DocumentVaultType = (typeof DOCUMENT_VAULT_TYPES)[number];

export const DOCUMENT_VAULT_STATUSES = [
  'draft',
  'active',
  'superseded',
  'revoked',
] as const;
export type DocumentVaultStatus = (typeof DOCUMENT_VAULT_STATUSES)[number];

export const DOCUMENT_VERIFICATION_STATES = [
  'unverified',
  'pending',
  'verified',
  'rejected',
] as const;
export type DocumentVerificationState =
  (typeof DOCUMENT_VERIFICATION_STATES)[number];

/**
 * Expiry-aware state used by the vault list: a stored document is only
 * "active" while it is still within its validity window;
 */
export function effectiveVaultStatus(doc: {
  status: string;
  expiry_date: string | null;
}): 'expired' | DocumentVaultStatus {
  if (doc.status === 'revoked') return 'revoked';
  if (doc.status === 'superseded') return 'superseded';
  if (doc.status === 'draft') return 'draft';
  if (doc.expiry_date && new Date(`${doc.expiry_date}T00:00:00.000Z`) < new Date()) {
    return 'expired';
  }
  return 'active';
}

/** Days until expiry; negative when already expired, null when never expires. */
export function daysUntilExpiry(expiryDate: string | Date | null): number | null {
  if (!expiryDate) return null;
  const expiry =
    expiryDate instanceof Date ? expiryDate : new Date(`${expiryDate}T00:00:00.000Z`);
  if (!Number.isFinite(expiry.getTime())) return null;
  return Math.ceil((expiry.getTime() - Date.now()) / 86_400_000);
}

@Entity('regulatory_documents')
@Check(
  'CHK_regulatory_document_type',
  `document_type IN (${DOCUMENT_VAULT_TYPES.map((t) => `'${t}'`).join(',')})`,
)
@Check(
  'CHK_regulatory_document_status',
  `status IN (${DOCUMENT_VAULT_STATUSES.map((s) => `'${s}'`).join(',')})`,
)
@Check(
  'CHK_regulatory_document_verification',
  `verification_state IN (${DOCUMENT_VERIFICATION_STATES.map((v) => `'${v}'`).join(',')})`,
)
@Index('UQ_regulatory_document_number', ['organization_id', 'document_number'], {
  unique: true,
})
@Index('IDX_regulatory_documents_org_expiry', [
  'organization_id',
  'expiry_date',
  'status',
])
export class RegulatoryDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  document_number: string;

  @Column({ length: 250 })
  title: string;

  @Column({ type: 'varchar', length: 40, default: 'other' })
  document_type: DocumentVaultType | string;

  @Column({ type: 'varchar', length: 40, default: 'active' })
  status: DocumentVaultStatus | string;

  @Column({ type: 'varchar', length: 40, default: 'unverified' })
  verification_state: DocumentVerificationState | string;

  @Column({ length: 200, default: '' })
  issuing_authority: string;

  @Column({ length: 160, default: '' })
  external_reference: string;

  @Column({ length: 40, default: 'organization' })
  scope: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ type: Date, nullable: true })
  issued_date: string | null;

  @Column({ type: Date, nullable: true })
  effective_date: string | null;

  @Column({ type: Date, nullable: true })
  expiry_date: string | null;

  @Column({ type: 'int', default: 30 })
  renewal_lead_days: number;

  @Column({ length: 500, default: '' })
  file_url: string;

  @Column({ length: 300, default: '' })
  file_name: string;

  @Column({ length: 100, default: '' })
  mime_type: string;

  @Column({ type: 'int', default: 0 })
  file_size: number;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column('uuid', { nullable: true })
  supersedes_document_id: string | null;

  @Column('uuid', { nullable: true })
  verified_by: string | null;

  @Column({ length: 200, default: '' })
  verified_by_name: string;

  @Column({ nullable: true })
  verified_at: Date | null;

  @Column({ type: 'text', default: '' })
  verification_notes: string;

  @Column({ nullable: true })
  reminded_at: Date | null;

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
