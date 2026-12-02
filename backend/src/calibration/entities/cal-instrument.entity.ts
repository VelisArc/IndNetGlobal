import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  CAL_INSTRUMENT_CATEGORIES,
  CAL_INSTRUMENT_STATUSES,
  CAL_RISK_CLASSES,
  type CalInstrumentCategory,
  type CalInstrumentStatus,
  type CalRiskClass,
} from '../calibration-math.util';

export { CAL_INSTRUMENT_CATEGORIES, CAL_INSTRUMENT_STATUSES, CAL_RISK_CLASSES };
export type { CalInstrumentCategory, CalInstrumentStatus, CalRiskClass };

/**
 * A measuring / test instrument under calibration control.
 *
 * Union-typed columns declare an explicit SQL type: TypeScript emits `Object`
 * for string-literal unions in decorator metadata and TypeORM cannot map that
 * under SQLite synchronize().
 */
@Entity('cal_instruments')
@Check(
  'CHK_cal_inst_category',
  "category IN ('dimensional','pressure','temperature','electrical','mass','torque','flow','humidity','force','other')",
)
@Check(
  'CHK_cal_inst_status',
  "status IN ('active','in_calibration','quarantined','retired')",
)
@Check('CHK_cal_inst_risk', "risk_class IN ('A','B','C')")
@Check('CHK_cal_inst_interval', 'calibration_interval_days >= 30')
@Check(
  'CHK_cal_inst_range',
  'range_min IS NULL OR range_max IS NULL OR range_max >= range_min',
)
@Index('UQ_cal_instrument_code', ['organization_id', 'instrument_code'], { unique: true })
@Index('IDX_cal_inst_org_status', ['organization_id', 'status'])
@Index('IDX_cal_inst_org_due', ['organization_id', 'next_due_date'])
export class CalInstrument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  instrument_code: string;

  @Column({ length: 250 })
  name: string;

  @Column({ length: 30, type: 'varchar' })
  category: CalInstrumentCategory;

  @Column({ length: 120, default: '' })
  manufacturer: string;

  @Column({ length: 120, default: '' })
  model: string;

  @Column({ length: 120, default: '' })
  serial_number: string;

  /** Optional link to the fixed-asset / serial register. */
  @Column('uuid', { nullable: true })
  asset_id: string | null;

  @Column({ length: 120, default: '' })
  location: string;

  @Column({ length: 120, default: '' })
  department: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  range_min: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  range_max: number | null;

  @Column({ length: 30, default: '' })
  unit: string;

  /** Relative tolerance in percent of reading, when applicable. */
  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  tolerance_pct: number | null;

  /** Absolute tolerance in the instrument unit, when applicable. */
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  tolerance_abs: number | null;

  /** Expanded uncertainty (k=2) in the instrument unit. */
  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  expanded_uncertainty: number | null;

  @Column({ type: 'int', default: 365 })
  calibration_interval_days: number;

  @Column({ length: 16, type: 'varchar', default: 'B' })
  risk_class: CalRiskClass;

  @Column({ length: 20, type: 'varchar', default: 'active' })
  status: CalInstrumentStatus;

  /** internal lab or external accredited provider. */
  @Column({ length: 200, default: '' })
  provider: string;

  @Column({ type: Date, nullable: true })
  last_calibration_date: Date | null;

  @Column({ type: Date, nullable: true })
  next_due_date: Date | null;

  @Column({ type: 'int', default: 0 })
  event_count: number;

  @Column({ type: 'int', default: 0 })
  oot_count: number;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
