import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A pricing rule that adjusts the price of a configured product or quote line
 * based on conditions such as quantity tiers, customer segment, contract,
 * validity window, or promotional code. Supports fixed-amount, percentage and
 * tiered adjustments.
 */
@Entity('cpq_pricing_rules')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'rule_type'])
@Index(['organization_id', 'status'])
export class CpqPricingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  product_id: string | null;

  @Column({ type: 'varchar', length: 80, nullable: false })
  code: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: false,
    default: 'volume_discount',
  })
  rule_type: string;

  @Column('jsonb', { nullable: false })
  condition: Record<string, any>;

  @Column('jsonb', { nullable: false })
  adjustment: Record<string, any>;

  @Column({ type: 'int', nullable: false, default: 0 })
  priority: number;

  @Column({ type: Date, nullable: true })
  effective_from: Date | null;

  @Column({ type: Date, nullable: true })
  effective_to: Date | null;

  @Column({ type: 'varchar', length: 8, nullable: false, default: 'INR' })
  currency: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'draft' })
  status: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
