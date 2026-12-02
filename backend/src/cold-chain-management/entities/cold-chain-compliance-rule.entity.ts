import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLD_CHAIN_COMPLIANCE_SCOPE = [
  'product_category',
  'asset',
  'lane',
  'global',
] as const;
export type ColdChainComplianceScope = (typeof COLD_CHAIN_COMPLIANCE_SCOPE)[number];

/** A compliance rule defining acceptable temperature bounds for cold chain goods. */
@Entity('cold_chain_compliance_rules')
@Check(
  "CHK_cold_chain_compliance_scope",
  "scope IN ('product_category','asset','lane','global')",
)
@Index('IDX_cold_chain_compliance_org_scope', ['organization_id', 'scope'])
@Index('IDX_cold_chain_compliance_category', ['organization_id', 'product_category'])
export class ColdChainComplianceRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  rule_name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'global' })
  scope: ColdChainComplianceScope;

  @Column({ length: 120, nullable: true })
  product_category: string | null;

  @Column('uuid', { nullable: true })
  asset_id: string | null;

  @Column({ length: 120, nullable: true })
  lane: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  min_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  max_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  target_temperature_c: number;

  @Column({ type: 'integer', default: 15 })
  excursion_threshold_minutes: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
