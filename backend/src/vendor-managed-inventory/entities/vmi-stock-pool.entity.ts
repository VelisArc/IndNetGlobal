import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VMI_POOL_STATUSES = ['active', 'blocked', 'closed'] as const;
export type VmiPoolStatus = (typeof VMI_POOL_STATUSES)[number];

/** One supplier-owned stock position for a SKU at one site. */
@Entity('vmi_stock_pools')
@Check('CHK_vmi_pool_status', "status IN ('active','blocked','closed')")
@Check('CHK_vmi_pool_nonnegative', 'on_hand_qty >= 0 AND reserved_qty >= 0')
@Index('UQ_vmi_pool', ['organization_id', 'agreement_id', 'product_sku', 'site_code'], {
  unique: true,
})
@Index('IDX_vmi_pool_org_agreement', ['organization_id', 'agreement_id', 'status'])
export class VmiStockPool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  agreement_id: string;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ length: 300, default: '' })
  product_name: string;

  @Column({ length: 120, default: 'MAIN' })
  site_code: string;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: VmiPoolStatus;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  on_hand_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  reserved_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  consumed_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ nullable: true })
  last_signal_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
