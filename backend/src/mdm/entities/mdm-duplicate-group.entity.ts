import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MDM_DUP_GROUP_STATUS = ['open', 'resolved', 'dismissed'] as const;
export type MdmDuplicateGroupStatus = (typeof MDM_DUP_GROUP_STATUS)[number];

/**
 * A detected duplicate group: candidate source records that Dice-coefficient
 * similarity flagged as likely the same real-world entity.
 */
@Entity('mdm_duplicate_groups')
@Check(
  "CHK_mdm_dup_group_status",
  "status IN ('open','resolved','dismissed')",
)
@Index('IDX_mdm_dup_group_org_domain', ['organization_id', 'domain_id'])
@Index('IDX_mdm_dup_group_org_status', ['organization_id', 'status'])
@Index('UQ_mdm_dup_group_code', ['organization_id', 'group_code'], { unique: true })
export class MdmDuplicateGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  domain_id: string;

  @Column({ length: 100 })
  group_code: string;

  @Column({ length: 20, default: 'open' })
  status: MdmDuplicateGroupStatus;

  /**
   * Dice similarity score 0-100 for the group as a whole.
   */
  @Column({ type: 'integer', default: 0 })
  similarity_score: number;

  /**
   * JSON array of source record ids in this group.
   */
  @Column('jsonb', { default: [] })
  member_record_ids: string[];

  /**
   * Human-readable reason why the records matched.
   */
  @Column({ type: 'text', default: '' })
  match_reason: string;

  /**
   * Id of the golden record this group was merged into (when resolved).
   */
  @Column({ type: 'uuid', nullable: true })
  merged_into_golden_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
