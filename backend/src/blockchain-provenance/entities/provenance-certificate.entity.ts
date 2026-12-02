import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CERTIFICATE_STATUS = [
  'issued',
  'valid',
  'revoked',
  'expired',
  'suspended',
] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUS)[number];

export const CERTIFICATE_TYPES = [
  'authenticity',
  'origin',
  'quality',
  'compliance',
  'sustainability',
  'carbon_neutral',
  'fair_trade',
  'custom',
] as const;
export type CertificateType = (typeof CERTIFICATE_TYPES)[number];

export interface CertificateHolder {
  holder_id?: string | null;
  holder_name?: string | null;
  holder_type?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
}

export interface CertificateIssuer {
  issuer_id?: string | null;
  issuer_name?: string | null;
  issuer_type?: string | null;
  organization_id?: string | null;
  digital_signature?: string | null;
}

export interface CertificateCredential {
  credential_id?: string | null;
  credential_type?: string | null;
  issuing_authority?: string | null;
  issue_date?: string | null;
  expiry_date?: string | null;
  credential_url?: string | null;
}

@Entity('provenance_certificates')
@Check(
  'CHK_provenance_certificates_status',
  "status IN ('issued','valid','revoked','expired','suspended')",
)
@Check(
  'CHK_provenance_certificates_type',
  "type IN ('authenticity','origin','quality','compliance','sustainability','carbon_neutral','fair_trade','custom')",
)
@Index('UQ_provenance_certificates_cert_id', ['organization_id', 'certificate_id'], {
  unique: true,
})
@Index('IDX_provenance_certificates_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_provenance_certificates_org_type', ['organization_id', 'type', 'status'])
@Index('IDX_provenance_certificates_product', ['product_id'])
export class ProvenanceCertificate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  certificate_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: CertificateType;

  @Column({ type: 'varchar', length: 24, default: 'issued' })
  status: CertificateStatus;

  @Column({ length: 200, nullable: true })
  product_id: string | null;

  @Column({ length: 200, nullable: true })
  serial_number: string | null;

  @Column({ length: 200, nullable: true })
  batch_number: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  holder: CertificateHolder;

  @Column({ type: 'simple-json', default: '{}' })
  issuer: CertificateIssuer;

  @Column({ type: 'simple-json', default: '[]' })
  credentials: CertificateCredential[];

  @Column({ type: 'text', default: '' })
  blockchain_tx_hash: string;

  @Column({ length: 100, nullable: true })
  blockchain_network: string | null;

  @Column({ length: 200, nullable: true })
  contract_address: string | null;

  @Column({ type: Date, nullable: true })
  issue_date: string | null;

  @Column({ type: Date, nullable: true })
  expiry_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 0 })
  verification_count: number;

  @Column({ nullable: true })
  last_verified_at: Date | null;

  @Column({ nullable: true })
  revoked_at: Date | null;

  @Column({ nullable: true })
  revocation_reason: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
