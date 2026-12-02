import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MDM_SURVIVORSHIP_STRATEGY = [
  'prefer_primary',
  'prefer_secondary',
  'richest',
  'newest',
] as const;
export type MdmSurvivorshipStrategy =
  (typeof MDM_SURVIVORSHIP_STRATEGY)[number];

/**
 * Per-domain, per-attribute survivorship rule. Tells the engine which source
 * record's value wins when building a golden record.
 */
@Entity('mdm_survivorship_rules')
@Check(
  "CHK_mdm_survivorship_strategy",
  "strategy IN ('prefer_primary','prefer_secondary','richest','newest')",
)
@Index('IDX_mdm_survivorship_org_domain', [
  'organization_id',
  'domain_id',
  'attribute_name',
])
@Index(
  'UQ_mdm_survivorship_domain_attribute',
  ['organization_id', 'domain_id', 'attribute_name'],
  { unique: true },
)
export class MdmSurvivorshipRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  domain_id: string;

  @Column({ length: 100 })
  attribute_name: string;

  @Column({ length: 32 })
  strategy: MdmSurvivorshipStrategy;

  /**
   * Optional preferred source table hint used by prefer_primary strategy.
   */
  @Column({ length: 100, nullable: true })
  preferred_source_table: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
