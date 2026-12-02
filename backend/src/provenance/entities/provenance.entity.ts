import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export const PROVENANCE_ASSET_STATUSES = [
  'registered',
  'in_transit',
  'received',
  'in_service',
  'recalled',
  'retired',
] as const;
export type ProvenanceAssetStatus = (typeof PROVENANCE_ASSET_STATUSES)[number];

export const PROVENANCE_EVENT_TYPES = [
  'registered',
  'manufactured',
  'inspected',
  'shipped',
  'received',
  'stored',
  'transferred',
  'serviced',
  'certified',
  'recalled',
  'retired',
  'custom',
] as const;
export type ProvenanceEventType = (typeof PROVENANCE_EVENT_TYPES)[number];

export const PROVENANCE_CERTIFICATE_STATUSES = [
  'active',
  'expired',
  'revoked',
] as const;
export type ProvenanceCertificateStatus =
  (typeof PROVENANCE_CERTIFICATE_STATUSES)[number];

/**
 * A physical or logical item whose custody and transformations are recorded in
 * an append-only hash chain. `current_hash` is the head of that chain.
 */
@Entity('pledger_assets')
@Check(
  'CHK_pledger_asset_status',
  `status IN (${PROVENANCE_ASSET_STATUSES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_pledger_asset_org_status', ['organization_id', 'status'])
@Index('IDX_pledger_asset_org_category', ['organization_id', 'category'])
@Unique('UQ_pledger_asset_code', ['organization_id', 'asset_code'])
export class ProvenanceAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  /** Tenant-unique human code, e.g. "SERIAL-2026-00091". */
  @Column({ type: 'varchar', length: 100 })
  asset_code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 100, default: '' })
  category: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  serial_number: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  sku: string | null;

  /** Link to an existing asset serial / product record when available. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  linked_entity_type: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  linked_entity_id: string | null;

  @Column({ type: 'varchar', length: 30, default: 'registered' })
  status: ProvenanceAssetStatus;

  /** Head of the hash chain; all-zero until the genesis event is appended. */
  @Column({ type: 'varchar', length: 64, default: '0'.repeat(64) })
  current_hash: string;

  @Column({ type: 'int', default: 0 })
  event_count: number;

  @Column({ type: 'varchar', length: 64, default: '0'.repeat(64) })
  merkle_root: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * One immutable entry in an asset's hash chain. Each event references the hash
 * of the previous event; a modification of any historical event invalidates
 * every later link. Events are never updated or deleted through the API.
 */
@Entity('pledger_events')
@Check(
  'CHK_pledger_event_type',
  `event_type IN (${PROVENANCE_EVENT_TYPES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_pledger_event_asset_seq', ['organization_id', 'asset_id', 'sequence'])
@Index('IDX_pledger_event_type', ['organization_id', 'event_type'])
@Unique('UQ_pledger_event_sequence', ['organization_id', 'asset_id', 'sequence'])
export class ProvenanceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid' })
  asset_id: string;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'varchar', length: 30 })
  event_type: ProvenanceEventType;

  @Column({ type: 'varchar', length: 64 })
  previous_hash: string;

  @Column({ type: 'varchar', length: 64 })
  event_hash: string;

  @Column({ type: Date })
  occurred_at: Date;

  @Column({ type: 'varchar', length: 200, default: '' })
  location: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  payload: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 200, default: '' })
  actor_name: string;

  @Column({ type: 'uuid', nullable: true })
  actor_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}

/** A shareable, verifiable statement about an asset's chain state. */
@Entity('pledger_certificates')
@Check(
  'CHK_pledger_certificate_status',
  `status IN (${PROVENANCE_CERTIFICATE_STATUSES.map((v) => `'${v}'`).join(',')})`,
)
@Index('IDX_pledger_certificate_org', ['organization_id', 'status'])
@Unique('UQ_pledger_certificate_number', ['organization_id', 'certificate_number'])
@Unique('UQ_pledger_certificate_token', ['public_token'])
export class ProvenanceCertificate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid' })
  asset_id: string;

  @Column({ type: 'varchar', length: 60 })
  certificate_number: string;

  /** Public, non-secret token used by external parties to verify the record. */
  @Column({ type: 'varchar', length: 64 })
  public_token: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  issued_to: string;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: ProvenanceCertificateStatus;

  @Column({ type: 'varchar', length: 64 })
  chain_head: string;

  @Column({ type: 'varchar', length: 64 })
  merkle_root: string;

  @Column({ type: 'int', default: 0 })
  event_count: number;

  @Column({ type: Date, nullable: true })
  valid_until: Date | null;

  @Column({ type: 'simple-json', nullable: true })
  summary: Record<string, unknown> | null;

  @Column({ type: 'uuid', nullable: true })
  issued_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/** Audit of every verification performed, including public token checks. */
@Entity('pledger_verifications')
@Index('IDX_pledger_verification_org', ['organization_id', 'created_at'])
@Index('IDX_pledger_verification_token', ['public_token'])
export class ProvenanceVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  asset_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  certificate_id: string | null;

  @Column({ type: 'varchar', length: 64, default: '' })
  public_token: string;

  @Column({ type: 'varchar', length: 30, default: 'chain' })
  method: string;

  @Column({ type: 'varchar', length: 20, default: 'valid' })
  result: string;

  @Column({ type: 'int', default: 0 })
  events_checked: number;

  @Column({ type: 'simple-json', nullable: true })
  details: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 200, default: '' })
  verified_by: string;

  @CreateDateColumn()
  created_at: Date;
}
