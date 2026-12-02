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
  CAL_EVENT_RESULTS,
  CAL_EVENT_TYPES,
  type CalEventResult,
  type CalEventType,
  type CalPoint,
} from '../calibration-math.util';

export { CAL_EVENT_RESULTS, CAL_EVENT_TYPES };
export type { CalEventResult, CalEventType };

/**
 * One calibration / verification event against an instrument. Immutable
 * once recorded: corrections are a new event of type 'verification'.
 */
@Entity('cal_events')
@Check(
  'CHK_cal_event_type',
  "event_type IN ('initial','periodic','after_repair','after_adjustment','verification')",
)
@Check('CHK_cal_event_result', "result IN ('pass','conditional','fail')")
@Index('IDX_cal_event_org_instrument', ['organization_id', 'instrument_id', 'performed_date'])
@Index('IDX_cal_event_org_result', ['organization_id', 'result'])
@Index('UQ_cal_event_no', ['organization_id', 'event_no'], { unique: true })
export class CalEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  instrument_id: string;

  @Column({ length: 40 })
  event_no: string;

  @Column({ length: 30, type: 'varchar' })
  event_type: CalEventType;

  @Column({ type: Date })
  performed_date: Date;

  @Column({ length: 200, default: '' })
  performed_by: string;

  /** internal lab or external provider name. */
  @Column({ length: 200, default: '' })
  provider: string;

  @Column({ length: 120, default: '' })
  certificate_no: string;

  /** Calibration points with reference / as-found / as-left readings. */
  @Column({ type: 'simple-json', default: '[]' })
  points: CalPoint[];

  @Column({ length: 20, type: 'varchar' })
  result: CalEventResult;

  /** As-found out-of-tolerance flag. */
  @Column({ type: 'boolean', default: false })
  oot: boolean;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  max_deviation: number | null;

  /** Max |deviation| as a percent of the applicable tolerance. */
  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  max_deviation_pct: number | null;

  /** Tolerance / expanded uncertainty. */
  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  tur: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  cost: number | null;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: Date, nullable: true })
  next_due_date: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
