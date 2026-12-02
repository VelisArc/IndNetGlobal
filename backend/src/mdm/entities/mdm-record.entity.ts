import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MDM_RECORD_STATUS = ['candidate', 'golden', 'merged', 'retired'] as const;
export type MdmRecordStatus = (typeof MDM_RECORD_STATUS)[number];

/**
 * One source master-data record (e.g. a product row from the live catalogue,
 * a supplier profile row, a CRM contact row) linked to an MDM domain.
 */
@Entity('mdm_records')
@Check(
  "CHK_mdm_record_status",
  "status IN ('candidate','golden','merged','retired')",
)
@Index('IDX_mdm_record_org_domain', ['organization_id', 'domain_id'])
@Index('IDX_mdm_record_org_status', ['organization_id', 'status'])
@Index('IDX_mdm_record_source', ['organization_id', 'source_table', 'source_id'])
@Index('UQ_mdm_record_source_domain', [
  'organization_id',
  'domain_id',
  'source_table',
  'source_id',
], { unique: true })
export class MdmRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  domain_id: string;

  @Column({ length: 100 })
  source_table: string;

  @Column({ length: 100 })
  source_id: string;

  /**
   * The raw source attribute payload keyed by attribute name.
   */
  @Column('jsonb', { default: {} })
  attributes: Record<string, any>;

  /**
   * Computed normalised/canonical attribute values used for matching and
   * survivorship scoring.
   */
  @Column('jsonb', { default: {} })
  normalized_attributes: Record<string, any>;

  @Column({ length: 20, default: 'candidate' })
  status: MdmRecordStatus;

  @Column({ type: 'integer', default: 0 })
  quality_score: number;

  @Column({ type: 'integer', default: 0 })
  completeness_score: number;

  @Column({ type: 'uuid', nullable: true })
  golden_record_id: string | null;

  @Column({ type: 'text', default: '' })
  match_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
