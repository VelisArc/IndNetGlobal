import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FTZ_ENTRY_TYPES = [
  'admission',
  'removal',
  'transfer',
  'scrap',
  'export',
] as const;
export type FtzEntryType = (typeof FTZ_ENTRY_TYPES)[number];

export const FTZ_INVENTORY_STATUSES = [
  'privileged_foreign',
  'nonprivileged_foreign',
  'domestic',
  'zone_restricted',
] as const;
export type FtzInventoryStatus = (typeof FTZ_INVENTORY_STATUSES)[number];

export const FTZ_ADMISSION_STATUSES = [
  'admitted',
  'in_zone',
  'removed',
  'exported',
  'scrapped',
] as const;
export type FtzAdmissionStatus = (typeof FTZ_ADMISSION_STATUSES)[number];

/**
 * One customs movement across a zone site boundary. Merchandise is `admitted`
 * (duty deferred), sits `in_zone`, and finally leaves through exactly one of
 * three duty events: `removed` for consumption (duty paid at the removal HTS
 * rate, possibly lower than the import rate — the inverted tariff), `exported`
 * or `scrapped` (both duty-free).
 */
@Entity('fz_admissions')
@Check(
  'CHK_fz_admission_entry_type',
  "entry_type IN ('admission','removal','transfer','scrap','export')",
)
@Check(
  'CHK_fz_admission_inventory_status',
  "inventory_status IN ('privileged_foreign','nonprivileged_foreign','domestic','zone_restricted')",
)
@Check(
  'CHK_fz_admission_status',
  "status IN ('admitted','in_zone','removed','exported','scrapped')",
)
@Check(
  'CHK_fz_admission_values',
  'quantity >= 0 AND unit_value >= 0 AND entered_value >= 0 AND removed_quantity >= 0 AND removed_value >= 0',
)
@Check(
  'CHK_fz_admission_duty',
  'duty_rate_pct >= 0 AND removal_duty_rate_pct >= 0 AND duty_deferred >= 0 AND duty_paid >= 0 AND duty_saved >= 0',
)
@Index('UQ_fz_admission_number', ['organization_id', 'admission_number'], {
  unique: true,
})
@Index('IDX_fz_admission_org_status', ['organization_id', 'status', 'entry_date'])
@Index('IDX_fz_admission_org_site', ['organization_id', 'site_id', 'entry_date'])
@Index('IDX_fz_admission_org_hts', ['organization_id', 'hts_code', 'entry_date'])
export class FtzAdmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  site_id: string;

  @Column({ length: 40 })
  admission_number: string;

  @Column({ type: 'varchar', length: 12 })
  entry_type: FtzEntryType;

  /** Customs entry (CBP Form 3461/7501 or FTZ 214 serial) reference. */
  @Column({ length: 60, default: '' })
  entry_number: string;

  @Column({ type: Date })
  entry_date: string;

  @Column({ length: 20 })
  hts_code: string;

  @Column({ length: 240, default: '' })
  hts_description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unit_value: number;

  /** quantity × unit_value: the customs value admitted into the zone. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  entered_value: number;

  /** Duty rate in force when the goods were imported. */
  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  duty_rate_pct: number;

  @Column({
    type: 'varchar',
    length: 24,
    default: 'nonprivileged_foreign',
  })
  inventory_status: FtzInventoryStatus;

  @Column({ type: 'varchar', length: 12, default: 'admitted' })
  status: FtzAdmissionStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  removed_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  removed_value: number;

  @Column({ type: Date, nullable: true })
  removal_date: string | null;

  /** Rate applied to the merchandise that actually left the zone. */
  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  removal_duty_rate_pct: number;

  /** Duty that a direct import of the same value would have paid. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_deferred: number;

  /** Duty assessed by CBP on the dutiable (consumed) portion. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_paid: number;

  /** Deferral benefit of this admission record. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_saved: number;

  /** Rate × value benefit captured when the removal rate beats the import rate. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  inverted_tariff_benefit: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
