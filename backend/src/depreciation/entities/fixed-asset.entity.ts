import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ASSET_STATUSES, DEPRECIATION_METHODS } from './depreciation.types';

export type AssetStatus = (typeof ASSET_STATUSES)[number];
export type DepreciationMethod = (typeof DEPRECIATION_METHODS)[number];

/**
 * A fixed asset on the register.
 *
 * `cost` is the capitalised amount, `salvage_value` the residual expectation,
 * and `depreciation_method`/`useful_life_months` fully determine the schedule.
 * `book_value` is the maintained written-down figure — it is updated, never
 * recomputed from history, so a partial-period disposal cannot drift.
 */
@Entity('fixed_assets')
@Check('CHK_fixed_asset_status', "status IN ('active','under_construction','idle','impaired','disposed','written_off')")
@Check('CHK_fixed_asset_method', "method IN ('straight_line','declining_balance','units_of_production','none')")
@Check('CHK_fixed_asset_cost', 'cost >= 0')
@Check('CHK_fixed_asset_salvage', 'salvage_value >= 0 AND salvage_value <= cost')
@Check('CHK_fixed_asset_life', 'useful_life_months >= 0')
@Index('UQ_fixed_asset_org_code', ['organization_id', 'asset_code'], { unique: true })
@Index('IDX_fixed_asset_org_status', ['organization_id', 'status'])
@Index('IDX_fixed_asset_org_category', ['organization_id', 'category'])
export class FixedAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  /** Human-facing register key, e.g. `FA-2026-0001`. */
  @Column({ length: 60 })
  asset_code: string;

  @Column({ length: 250 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 40, default: 'other' })
  category: string;

  /** Purchase order or capitalisation document this asset came from. */
  @Column({ length: 64, nullable: true })
  source_reference: string | null;

  @Column({ type: Date })
  capitalized_date: string;

  @Column({ type: Date, nullable: true })
  in_service_date: string | null;

  @Column({ length: 120, default: '' })
  custodian: string;

  @Column({ length: 120, default: '' })
  location: string;

  @Column({ length: 64, nullable: true })
  supplier_id: string | null;

  @Column({ length: 250, default: '' })
  supplier_name: string;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  cost: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  salvage_value: number;

  /** Method name plus its parameters. */
  @Column({ type: 'varchar', length: 40, default: 'straight_line' })
  method: DepreciationMethod;

  @Column({ type: 'int', default: 60 })
  useful_life_months: number;

  /** Declining-balance rate in percent (used only by that method). */
  @Column({ type: 'decimal', precision: 6, scale: 2, default: 20 })
  rate_percent: number;

  /** Units produced / hours run so far (units-of-production method). */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  produced_quantity: number;

  /** Total productive capacity expected over the asset's life. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_quantity: number;

  /** Accumulated depreciation. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  accumulated_depreciation: number;

  /** Written-down value (cost - accumulated, refurbished on dispose). */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  book_value: number;

  @Column({ type: Date, nullable: true })
  last_depreciated_through: string | null;

  @Column({ type: 'varchar', length: 40, default: 'active' })
  status: AssetStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
