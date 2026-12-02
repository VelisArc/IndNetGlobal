import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CALIBRATION_RESULTS = ['pass', 'fail', 'limited'] as const;
export type CalibrationResult = (typeof CALIBRATION_RESULTS)[number];

export const CALIBRATION_STATUSES = [
  'valid',
  'due',
  'expired',
  'recalled',
] as const;
export type CalibrationStatus = (typeof CALIBRATION_STATUSES)[number];

/** Certificates inside this window are flagged `due`. */
export const CALIBRATION_DUE_WINDOW_DAYS = 30;

/**
 * Calibration certificate for an instrument. `status` is always derived
 * server-side from `calibration_date` / `due_date` on write; only `revoke`
 * overrides it to `recalled`;
 */
@Entity('asset_calibrations')
@Check(
  'CHK_asset_cal_result',
  "result IN ('pass','fail','limited')",
)
@Check(
  'CHK_asset_cal_status',
  "status IN ('valid','due','expired','recalled')",
)
@Check(
  'CHK_asset_cal_dates',
  'due_date >= calibration_date',
)
@Index('IDX_asset_cal_org_asset', [
  'organization_id',
  'asset_id',
  'due_date',
])
@Index('IDX_asset_cal_org_status', [
  'organization_id',
  'status',
  'due_date',
])
export class AssetCalibration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  asset_id: string;

  @Column({ length: 120 })
  certificate_number: string;

  @Column({ type: Date })
  calibration_date: string;

  @Column({ type: Date })
  due_date: string;

  @Column({ length: 200 })
  performed_by: string;

  @Column({ length: 200, nullable: true })
  method: string | null;

  @Column({ length: 200, nullable: true })
  standard_reference: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pass' })
  result: CalibrationResult;

  @Column({ length: 300, nullable: true })
  deviation: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 20, default: 'valid' })
  status: CalibrationStatus;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
