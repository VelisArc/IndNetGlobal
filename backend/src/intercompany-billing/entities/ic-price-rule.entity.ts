import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A per-SKU transfer price rule that overrides the agreement default. */
@Entity('ic_price_rules')
@Check('CHK_ic_price_rule_amount', 'list_price >= 0 AND floor_price >= 0')
@Check('CHK_ic_price_rule_order', 'floor_price <= list_price')
@Index('UQ_ic_price_rule_sku', ['organization_id', 'agreement_id', 'sku'], {
  unique: true,
})
@Index('IDX_ic_price_rule_agreement', ['organization_id', 'agreement_id'])
export class IcPriceRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  agreement_id: string;

  @Column({ length: 80 })
  sku: string;

  @Column({ length: 240, default: '' })
  description: string;

  /** Standard cost used by the cost-plus method. */
  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  standard_cost: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  list_price: number;

  /** Minimum acceptable price; a quoted price below it is refused. */
  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  floor_price: number;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}