import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLD_CHAIN_CERTIFICATE_STATUS = [
  'draft',
  'issued',
  'expired',
  'revoked',
] as const;
export type ColdChainCertificateStatus = (typeof COLD_CHAIN_CERTIFICATE_STATUS)[number];

export const COLD_CHAIN_CERTIFICATE_TYPE = [
  'gdp',
  'haccp',
  'fda',
  'custom',
] as const;
export type ColdChainCertificateType = (typeof COLD_CHAIN_CERTIFICATE_TYPE)[number];

/** A cold chain compliance certificate issued for an asset or lane. */
@Entity('cold_chain_certificates')
@Check(
  "CHK_cold_chain_cert_status",
  "status IN ('draft','issued','expired','revoked')",
)
@Check(
  "CHK_cold_chain_cert_type",
  "certificate_type IN ('gdp','haccp','fda','custom')",
)
@Index('UQ_cold_chain_cert_number', ['organization_id', 'certificate_number'], {
  unique: true,
})
@Index('IDX_cold_chain_cert_org_status', ['organization_id', 'status'])
@Index('IDX_cold_chain_cert_org_asset', ['organization_id', 'asset_id'])
export class ColdChainCertificate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  certificate_number: string;

  @Column({ length: 200 })
  certificate_name: string;

  @Column({ type: 'varchar', length: 20, default: 'custom' })
  certificate_type: ColdChainCertificateType;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ColdChainCertificateStatus;

  @Column('uuid', { nullable: true })
  asset_id: string | null;

  @Column({ length: 120, nullable: true })
  lane: string | null;

  @Column({ type: Date, nullable: true })
  issue_date: Date | null;

  @Column({ type: Date, nullable: true })
  expiry_date: Date | null;

  @Column({ length: 200, nullable: true })
  issuing_authority: string | null;

  @Column({ type: 'text', default: '' })
  scope: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'save', type: 'jsonb', nullable: true })
  save: any;
}
