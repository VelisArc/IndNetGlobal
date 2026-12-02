import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { RUN_STATUSES } from './depreciation.types';

/**
 * A posted depreciation run for one period.
 *
 * A run is an immutable ledger of every charge it produced; reversing it means
 * writing a *new* run of the opposite sign rather than editing this one, so the
 * audit trail of what actually hit the books stays intact.
 */
@Entity('depreciation_runs')
@Check('CHK_depreciation_run_status', "status IN ('draft','posted','reversed')")
@Check('CHK_depreciation_run_amounts', 'total_amount >= 0 AND asset_count >= 0')
@Index('UQ_depreciation_run_period', ['organization_id', 'period'], { unique: true })
@Index('IDX_depreciation_run_org_status', ['organization_id', 'status'])
export class DepreciationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 32 })
  period: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column({ type: 'int', default: 0 })
  asset_count: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_amount: number;

  @Column({ type: 'int', default: 0 })
  skipped_count: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: (typeof RUN_STATUSES)[number];

  @Column({ length: 64, nullable: true })
  posted_by: string | null;

  @Column({ type: Date, nullable: true })
  posted_at: Date | null;

  @Column({ length: 64, nullable: true })
  reversed_by: string | null;

  @Column({ type: Date, nullable: true })
  reversed_at: Date | null;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
