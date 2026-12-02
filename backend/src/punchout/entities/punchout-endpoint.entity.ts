import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PUNCHOUT_PROTOCOLS = ['oci', 'cxml'] as const;
export type PunchoutProtocol = (typeof PUNCHOUT_PROTOCOLS)[number];

export const PUNCHOUT_ENDPOINT_STATUSES = [
  'draft',
  'active',
  'suspended',
] as const;
export type PunchoutEndpointStatus = (typeof PUNCHOUT_ENDPOINT_STATUSES)[number];

/**
 * A buyer-side punchout endpoint. Credentials are never stored here: only a
 * reference to the secret in the credential vault is persisted.
 */
@Entity('punchout_endpoints')
@Check(
  'CHK_punchout_endpoint_protocol',
  "protocol IN ('oci','cxml')",
)
@Check(
  'CHK_punchout_endpoint_status',
  "status IN ('draft','active','suspended')",
)
@Check(
  'CHK_punchout_endpoint_ttl',
  'session_ttl_minutes >= 5 AND session_ttl_minutes <= 1440',
)
@Index('UQ_punchout_endpoint_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_punchout_endpoint_org_status', [
  'organization_id',
  'status',
])
export class PunchoutEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 16, default: 'cxml' })
  protocol: PunchoutProtocol;

  /** Buyer system identity used to authenticate this endpoint. */
  @Column({ length: 120 })
  buyer_identity: string;

  /** Buyer-supplied shared secret reference, never the secret itself. */
  @Column({ length: 200, default: '' })
  secret_ref: string;

  /** Destination the supplier pushes the returned cart back to. */
  @Column({ length: 500 })
  return_url: string;

  /** Optional buyer network identifier used by Ariba-style marketplaces. */
  @Column({ length: 120, default: '' })
  network_id: string;

  /** Caller's own system used for correlation, e.g. "SAP-MM". */
  @Column({ length: 80, default: '' })
  from_domain: string;

  /** Supplier's domain used for correlation, e.g. "supplier-cxml". */
  @Column({ length: 80, default: '' })
  to_domain: string;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'integer', default: 60 })
  session_ttl_minutes: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: PunchoutEndpointStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}