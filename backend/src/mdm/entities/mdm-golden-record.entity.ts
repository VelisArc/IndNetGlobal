import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MDM_GOLDEN_STATUS = ['proposed', 'approved', 'superseded', 'retired'] as const;
export type MdmGoldenStatus = (typeof MDM_GOLDEN_STATUS)[number];

/**
 * One golden master record for a domain. Built by survivorship from one or
 * more source records; a merge retires the losing sources and keeps this row.
 */
@Entity('mdm_golden_records')
@Check(
  "CHK_mdm_golden_status",
  "status IN ('proposed','approved','superseded','retired')",
)
@Index('IDX_mdm_golden_org_domain', ['organization_id', 'domain_id'])
@Index('IDX_mdm_golden_org_status', ['organization_id', 'status'])
@Index('UQ_mdm_golden_golden_code', ['organization_id', 'domain_id', 'golden_code'], {
  unique: true,
})
export class MdmGoldenRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  domain_id: string;

  @Column({ length: 120 })
  golden_code: string;

  @Column({ type: 'text', default: '' })
  golden_name: string;

  /**
   * Survived attribute values chosen from source records per survivorship
   * strategy (prefer_primary / prefer_secondary / richest / newest).
   */
  @Column('jsonb', { default: {} })
  attributes: Record<string, any>;

  @Column({ length: 20, default: 'proposed' })
  status: MdmGoldenStatus;

  /**
   * Number of source records that contributed to this golden record.
   */
  @Column({ type: 'integer', default: 0 })
  source_count: number;

  /**
   * Confidence 0-100 assigned by the survivorship engine.
   */
  @Column({ type: 'integer', default: 0 })
  confidence_score: number;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ type: 'text', default: '' })
  merge_note: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
