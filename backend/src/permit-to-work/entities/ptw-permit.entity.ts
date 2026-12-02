import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PTW_PERMIT_TYPES = [
  'hot_work',
  'confined_space',
  'work_at_height',
  'electrical',
  'excavation',
  'lifting',
  'cold_work',
  'ground_disturbance',
] as const;
export type PtwPermitType = (typeof PTW_PERMIT_TYPES)[number];

export const PTW_PERMIT_STATUSES = [
  'draft',
  'pending_approval',
  'active',
  'suspended',
  'closed',
  'cancelled',
  'expired',
] as const;
export type PtwPermitStatus = (typeof PTW_PERMIT_STATUSES)[number];

export const PTW_RISK_LEVELS = ['low', 'medium', 'high', 'extreme'] as const;
export type PtwRiskLevel = (typeof PTW_RISK_LEVELS)[number];

/** One permit to work covering a task, a crew, an area and a validity window. */
@Entity('pw_permits')
@Check(
  'CHK_pw_permit_type',
  "permit_type IN ('hot_work','confined_space','work_at_height','electrical','excavation','lifting','cold_work','ground_disturbance')",
)
@Check(
  'CHK_pw_permit_status',
  "status IN ('draft','pending_approval','active','suspended','closed','cancelled','expired')",
)
@Check('CHK_pw_permit_risk', "risk_level IN ('low','medium','high','extreme')")
@Check('CHK_pw_permit_crew', 'crew_size >= 0')
@Check('CHK_pw_permit_window', 'valid_from IS NULL OR valid_to >= valid_from')
@Index('UQ_pw_permit_number', ['organization_id', 'permit_number'], {
  unique: true,
})
@Index('IDX_pw_permit_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_pw_permit_org_valid_to', ['organization_id', 'valid_to'])
@Index('IDX_pw_permit_org_type', ['organization_id', 'permit_type', 'risk_level'])
@Index('IDX_pw_permit_org_contractor', ['organization_id', 'contractor_company'])
@Index('IDX_pw_permit_org_requester', ['organization_id', 'requested_by'])
export class PtwPermit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  permit_number: string;

  @Column({ type: 'varchar', length: 24, default: 'cold_work' })
  permit_type: PtwPermitType;

  @Column({ length: 120, default: '' })
  work_order_ref: string;

  @Column({ length: 240, default: '' })
  title: string;

  @Column({ length: 240, default: '' })
  work_location: string;

  @Column({ length: 160, default: '' })
  work_area: string;

  @Column({ length: 200, default: '' })
  contractor_company: string;

  @Column({ length: 160, default: '' })
  contractor_contact: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  requested_by: string | null;

  @Column({ length: 200, default: '' })
  requested_by_name: string;

  @Column({ type: 'integer', default: 0 })
  crew_size: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  risk_level: PtwRiskLevel;

  @Column({ type: 'timestamptz', nullable: true })
  valid_from: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  valid_to: Date | null;

  @Column({ type: 'boolean', default: false })
  fire_watch_required: boolean;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: PtwPermitStatus;

  @Column({ type: 'timestamptz', nullable: true })
  activated_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  suspended_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  resumed_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  closed_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expired_at: Date | null;

  @Column({ type: 'text', default: '' })
  suspension_reason: string;

  @Column({ type: 'text', default: '' })
  cancellation_reason: string;

  @Column({ type: 'integer', default: 0 })
  isolation_required_count: number;

  @Column({ type: 'integer', default: 0 })
  isolation_verified_count: number;

  @Column({ type: 'timestamptz', nullable: true })
  last_gas_test_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  jsa_step_count: number;

  @Column({ type: 'integer', default: 0 })
  jsa_max_residual_rating: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}