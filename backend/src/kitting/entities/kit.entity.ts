import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const KIT_STATUSES = ['draft', 'active', 'inactive'] as const;
export type KitStatus = (typeof KIT_STATUSES)[number];

export const KIT_PRICING_MODES = [
  'fixed',
  'sum_components',
  'discount_pct',
] as const;
export type KitPricingMode = (typeof KIT_PRICING_MODES)[number];

/** A sellable bundle assembled from governed component SKUs. */
@Entity('kits')
@Check('CHK_kit_status', "status IN ('draft','active','inactive')")
@Check(
  'CHK_kit_pricing_mode',
  "pricing_mode IN ('fixed','sum_components','discount_pct')",
)
@Check('CHK_kit_pricing', 'fixed_price >= 0 AND discount_pct >= 0 AND discount_pct <= 100')
@Index('UQ_kit_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_kit_org_status', ['organization_id', 'status', 'created_at'])
export class Kit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: KitStatus;

  @Column({ type: 'varchar', length: 20, default: 'sum_components' })
  pricing_mode: KitPricingMode;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  fixed_price: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discount_pct: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ length: 120, default: 'EA' })
  uom: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
