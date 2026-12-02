import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * One asset's depreciation charge inside a run.
 *
 * `before`/`after` capture the book value either side of the charge so the
 * register can be reconciled against the ledger without replaying history.
 */
@Entity('depreciation_entries')
@Check('CHK_depreciation_entry_mode', "mode IN ('charge','reversal')")
@Check('CHK_depreciation_entry_amount', 'amount >= 0')
@Index('IDX_depreciation_entry_run', ['run_id'])
@Index('IDX_depreciation_entry_asset', ['organization_id', 'asset_id', 'period'])
export class DepreciationEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 64 })
  run_id: string;

  @Column({ length: 64 })
  asset_id: string;

  @Column({ length: 60 })
  asset_code: string;

  @Column({ length: 250, default: '' })
  asset_name: string;

  @Column({ length: 32 })
  period: string;

  @Column({ length: 40, default: 'straight_line' })
  method: string;

  @Column({ type: 'varchar', length: 20, default: 'charge' })
  mode: 'charge' | 'reversal';

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  accumulated_before: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  accumulated_after: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  book_before: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  book_after: number;

  /** 0-1 progress through the depreciable base over the asset's life. */
  @Column({ type: 'decimal', precision: 6, scale: 4, default: 0 })
  life_fraction: number;

  @Column({ type: 'text', default: '' })
  skip_reason: string;

  @CreateDateColumn()
  created_at: Date;
}