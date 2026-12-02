import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IH_SAMPLE_STATUSES = [
  'valid',
  'invalid_flow',
  'invalid_duration',
  'voided',
] as const;
export type IhSampleStatus = (typeof IH_SAMPLE_STATUSES)[number];

/**
 * An individual personal exposure sample. Results are compared against the
 * agent's limits: `exposure_index` is the measured concentration expressed as a
 * percentage of the 8-hr TLV-TWA, and the STEL/ceiling flags catch short
 * duration peaks that the TWA would otherwise hide.
 */
@Entity('ih_samples')
@Check(
  'CHK_ih_sample_status',
  "status IN ('valid','invalid_flow','invalid_duration','voided')",
)
@Check(
  'CHK_ih_sample_values',
  'duration_minutes >= 0 AND result_value >= 0 AND exposure_index >= 0',
)
@Check('CHK_ih_sample_flow', 'flow_rate_l_min >= 0 AND target_volume_l >= 0')
@Index('UQ_ih_sample_number', ['organization_id', 'sample_number'], {
  unique: true,
})
@Index('IDX_ih_sample_org_status', ['organization_id', 'status', 'sampling_start'])
@Index('IDX_ih_sample_org_plan', ['organization_id', 'plan_id', 'sampling_start'])
@Index('IDX_ih_sample_org_agent', ['organization_id', 'agent_id'])
@Index('IDX_ih_sample_org_worker', ['organization_id', 'worker_id'])
@Index('IDX_ih_sample_org_parent', ['organization_id', 'parent_sample_id'])
export class IhSample {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  sample_number: string;

  @Column('uuid')
  plan_id: string;

  @Column({ length: 40, default: '' })
  plan_number: string;

  /** Worker sampled; null for area/static samples. */
  @Column('uuid', { nullable: true })
  worker_id: string | null;

  @Column({ length: 200, default: '' })
  worker_name: string;

  /** Job role or similar-exposure-group (SEG) identifier. */
  @Column({ length: 200, default: '' })
  role: string;

  @Column({ length: 120, default: '' })
  area: string;

  @Column('uuid')
  agent_id: string;

  @Column({ length: 40, default: '' })
  agent_code: string;

  @Column({ length: 200, default: '' })
  agent_name: string;

  /** Limit snapshot copied from the agent at sampling time. */
  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  tlv_twa: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  tlv_stel: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  tlv_ceiling: number;

  @Column({ type: 'timestamptz', nullable: true })
  sampling_start: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  sampling_end: Date | null;

  @Column({ type: 'integer', default: 0 })
  duration_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  flow_rate_l_min: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, default: 0 })
  target_volume_l: number;

  @Column({ type: 'decimal', precision: 16, scale: 4, default: 0 })
  result_value: number;

  @Column({ type: 'varchar', length: 12, default: 'ppm' })
  result_unit: string;

  /** result_value / tlv_twa expressed as a percentage. */
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  exposure_index: number;

  @Column({ type: 'boolean', default: false })
  stel_exceeded: boolean;

  @Column({ type: 'boolean', default: false })
  ceiling_exceeded: boolean;

  @Column({ type: 'varchar', length: 20, default: 'valid' })
  status: IhSampleStatus;

  @Column({ length: 200, default: '' })
  laboratory: string;

  @Column({ length: 120, default: '' })
  lab_reference: string;

  /** Laboratory method blank accompanying the batch. */
  @Column({ type: 'boolean', default: false })
  method_blank: boolean;

  /** Parent sample for batch / SEG submissions. */
  @Column('uuid', { nullable: true })
  parent_sample_id: string | null;

  @Column('uuid', { nullable: true })
  reviewed_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}