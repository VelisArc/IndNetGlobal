import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { ClaimPriority } from '../freight-claims-math.util';

export const CLAIM_TYPES = [
  'damage',
  'shortage',
  'loss',
  'delay',
  'temperature',
  'refusal',
  'contamination',
] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const CLAIM_STATUSES = [
  'draft',
  'submitted',
  'acknowledged',
  'investigating',
  'settled',
  'denied',
  'withdrawn',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/**
 * A cargo claim raised against a carrier for damage, shortage, loss, delay,
 * temperature excursion, refused freight or contamination. Carrier liability is
 * expressed as a percentage split between carrier and shipper; reserves and
 * recoveries are accumulated on the claim as child rows are appended.
 */
@Entity('fc_claims')
@Check(
  'CHK_fc_claim_type',
  "claim_type IN ('damage','shortage','loss','delay','temperature','refusal','contamination')",
)
@Check(
  'CHK_fc_claim_status',
  "status IN ('draft','submitted','acknowledged','investigating','settled','denied','withdrawn')",
)
@Check(
  'CHK_fc_claim_amounts',
  'claimed_amount >= 0 AND reserve_amount >= 0 AND recovered_amount >= 0 AND settled_amount >= 0',
)
@Check('CHK_fc_claim_liability', 'liability_pct >= 0 AND liability_pct <= 100')
@Check('CHK_fc_claim_days', 'late_filing_days >= 0 AND aging_days >= 0')
@Check(
  'CHK_fc_claim_priority',
  "priority IN ('low','medium','high','critical')",
)
@Check('CHK_fc_claim_priority_score', 'priority_score >= 0 AND priority_score <= 100')
@Check('CHK_fc_claim_currency', "currency ~ '^[A-Z]{3}$'")
@Index('UQ_fc_claim_number', ['organization_id', 'claim_number'], {
  unique: true,
})
@Index('IDX_fc_claim_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_fc_claim_org_priority', ['organization_id', 'priority_score'])
@Index('IDX_fc_claim_org_type', ['organization_id', 'claim_type'])
@Index('IDX_fc_claim_org_carrier', ['organization_id', 'carrier_name'])
@Index('IDX_fc_claim_org_filed', ['organization_id', 'filed_date'])
@Index('IDX_fc_claim_org_assigned', ['organization_id', 'assigned_to', 'status'])
export class CargoClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  claim_number: string;

  @Column({ length: 200, default: '' })
  carrier_name: string;

  @Column('uuid', { nullable: true })
  carrier_id: string | null;

  @Column({ length: 20, default: '' })
  carrier_scac: string;

  @Column({ length: 80, default: '' })
  shipment_ref: string;

  @Column({ length: 60, default: '' })
  bol_number: string;

  @Column({ length: 60, default: '' })
  pro_number: string;

  @Column({ type: 'varchar', length: 24, default: 'damage' })
  claim_type: ClaimType;

  @Column({ type: Date, nullable: true })
  incident_date: string | null;

  @Column({ type: Date, nullable: true })
  filed_date: string | null;

  @Column({ type: Date, nullable: true })
  filing_deadline: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  claimed_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  liability_pct: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ClaimStatus;

  @Column({ type: 'varchar', length: 12, default: 'medium' })
  priority: ClaimPriority;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  priority_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  reserve_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  recovered_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  settled_amount: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  late_filing: boolean;

  @Column({ type: 'integer', default: 0 })
  late_filing_days: number;

  @Column({ type: 'integer', default: 0 })
  aging_days: number;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: Date, nullable: true })
  acknowledged_date: string | null;

  @Column({ type: Date, nullable: true })
  closed_at: string | null;

  @Column('uuid', { nullable: true })
  assigned_to: string | null;

  @Column({ length: 200, default: '' })
  assigned_name: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
