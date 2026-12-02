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
  CAL_OOT_STATUSES,
  type CalOotStatus,
} from '../calibration-math.util';

export { CAL_OOT_STATUSES };
export type { CalOotStatus };

/**
 * Out-of-tolerance impact assessment. When an instrument is found OOT, every
 * measurement taken since its last known-good calibration is suspect; this
 * record tracks the recall window, the affected items and the disposition.
 */
@Entity('cal_oot_assessments')
@Check('CHK_cal_oot_status', "status IN ('open','in_review','closed')")
@Index('UQ_cal_oot_no', ['organization_id', 'assessment_no'], { unique: true })
@Index('IDX_cal_oot_org_status', ['organization_id', 'status'])
@Index('IDX_cal_oot_org_instrument', ['organization_id', 'instrument_id'])
export class CalOotAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  assessment_no: string;

  @Column('uuid')
  instrument_id: string;

  /** The calibration event that revealed the OOT condition. */
  @Column('uuid')
  triggered_by_event_id: string;

  /** Optional NCR raised in the quality module. */
  @Column('uuid', { nullable: true })
  ncr_id: string | null;

  @Column({ type: Date })
  detected_date: Date;

  /** Start of the suspect window (last known-good calibration), if known. */
  @Column({ type: Date, nullable: true })
  affected_since: Date | null;

  @Column({ type: Date })
  affected_until: Date;

  /** Days in the suspect window; null when the start is unknown. */
  @Column({ type: 'int', nullable: true })
  affected_days: number | null;

  /** Affected SKUs / lots / inspections / shipments, free-form references. */
  @Column({ type: 'simple-json', default: '[]' })
  impacted_items: string[];

  @Column({ length: 20, type: 'varchar', default: 'open' })
  status: CalOotStatus;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  disposition: string;

  @Column({ length: 120, default: '' })
  capa_ref: string;

  @Column('uuid', { nullable: true })
  reviewed_by: string | null;

  @Column({ length: 200, default: '' })
  reviewed_by_name: string;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
