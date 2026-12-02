import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DRAWBACK_RATE_SOURCES = [
  'column 1 general',
  'column 1 special',
] as const;
export type DrawbackRateSource = (typeof DRAWBACK_RATE_SOURCES)[number];

/**
 * Effective drawback rate for an HTS code. Rates are append-only windows: a
 * superseded rate is closed with `effective_to`, never deleted, so historical
 * claims keep pointing at the rate that was in force when they were filed.
 */
@Entity('db_rates')
@Check(
  'CHK_db_rate_source',
  "source IN ('column 1 general','column 1 special')",
)
@Check(
  'CHK_db_rate_values',
  'rate_pct >= 0 AND (effective_to IS NULL OR effective_to >= effective_from)',
)
@Index('UQ_db_rate_window', ['organization_id', 'hts_code', 'source', 'effective_from'], {
  unique: true,
})
@Index('IDX_db_rate_org_hts', ['organization_id', 'hts_code', 'effective_from'])
@Index('IDX_db_rate_org_active', ['organization_id', 'is_active'])
export class DrawbackRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 20 })
  hts_code: string;

  @Column({ length: 240, default: '' })
  hts_description: string;

  /** Recoverable percentage of duty paid on imported merchandise. */
  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  rate_pct: number;

  @Column({ type: Date })
  effective_from: string;

  /** NULL while the rate is still in force. */
  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  @Column({
    type: 'varchar',
    length: 16,
    default: 'column 1 general',
  })
  source: DrawbackRateSource;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ length: 240, default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
