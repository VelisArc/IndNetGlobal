import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Running balance of merchandise held in a zone site per HTS code. The
 * weighted-average unit cost is maintained on every admission so removals can
 * be valued without a perpetual FIFO ledger.
 *
 * The duty columns decompose the duty that a direct import would have paid:
 * `duty_deferred` is what is still owed if the balance is removed, and the two
 * relief columns are what the zone actually avoided (removals priced at the
 * removal rate, and duty-free exits such as exports and scrap).
 */
@Entity('fz_inventory')
@Check(
  'CHK_fz_inventory_balances',
  'admitted_quantity >= 0 AND admitted_value >= 0 AND removed_quantity >= 0 AND removed_value >= 0 AND exported_quantity >= 0 AND exported_value >= 0 AND scrapped_quantity >= 0 AND scrapped_value >= 0',
)
@Check(
  'CHK_fz_inventory_zone',
  'in_zone_quantity >= 0 AND in_zone_value >= 0 AND weighted_average_cost >= 0',
)
@Check(
  'CHK_fz_inventory_duty',
  'duty_deferred >= 0 AND duty_paid >= 0 AND duty_relief_removal >= 0 AND duty_free_exit_savings >= 0',
)
@Index('UQ_fz_inventory_site_hts', ['organization_id', 'site_id', 'hts_code'], {
  unique: true,
})
@Index('IDX_fz_inventory_org_hts', ['organization_id', 'hts_code'])
export class FtzInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  site_id: string;

  @Column({ length: 20 })
  hts_code: string;

  @Column({ length: 240, default: '' })
  hts_description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  admitted_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  admitted_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  removed_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  removed_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  exported_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  exported_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scrapped_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  scrapped_value: number;

  /** Quantity still physically inside the zone (admitted − all outbound). */
  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  in_zone_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  in_zone_value: number;

  /** Weighted-average landed unit cost, refreshed on every admission. */
  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weighted_average_cost: number;

  /** Duty still owed if the remaining in-zone balance is removed. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_deferred: number;

  /** Duty actually assessed on merchandise removed for consumption. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_paid: number;

  /** Import-rate relief earned when the removal rate was lower. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_relief_removal: number;

  /** Duty never assessed because the goods were exported or scrapped. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  duty_free_exit_savings: number;

  @Column({ type: Date, nullable: true })
  last_admission_date: string | null;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
