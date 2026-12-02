import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export const MERGE_PRECEDENCE = ['prefer_primary', 'prefer_secondary', 'richest'] as const;
export type MergePrecedence = (typeof MERGE_PRECEDENCE)[number];

/**
 * Audit record of an executed survivorship merge;
 *
 * `before`/`after` capture the field values of both records so a merge can be
 * reversed manually. The merge itself never deletes the losing record — it is
 * flagged instead — because the losing row is usually referenced by order and
 * procurement history;
 */
@Entity('governance_merges')
@Index('IDX_governance_merge_org_domain', ['organization_id', 'domain', 'created_at'])
export class GovernanceMerge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  /** The surviving ("golden") record. */
  @Column({ length: 64 })
  primary_record_id: string;

  @Column({ length: 64 })
  merged_record_id: string;

  @Column({ type: 'varchar', length: 40 })
  precedence: MergePrecedence;

  @Column({ type: 'int', default: 0 })
  fields_changed: number;

  @Column({ type: 'simple-json', nullable: true })
  changes: Array<{ field: string; before: unknown; after: unknown }>;

  @Column({ length: 64, nullable: true })
  candidate_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
