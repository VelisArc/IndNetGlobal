import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CpqConfigurationOption } from './cpq-configuration-option.entity';
import { CpqConfigurationRule } from './cpq-configuration-rule.entity';

/**
 * A sellable product that can be configured through CPQ. Defines the option
 * groups (e.g. colour, capacity, material) that buyers choose from, plus the
 * base price and compatibility rules that drive the configuration engine.
 */
@Entity('cpq_product_configurations')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'status'])
export class CpqProductConfiguration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'varchar', length: 40, nullable: false })
  code: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 80, nullable: false, default: 'standard' })
  product_type: string;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  base_price: number;

  @Column({ type: 'varchar', length: 8, nullable: false, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'draft' })
  status: string;

  @Column('simple-array', { nullable: true })
  tags: string[];

  @Column('jsonb', { nullable: true })
  attributes: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CpqConfigurationOption, (opt) => opt.product)
  options: CpqConfigurationOption[];

  @OneToMany(() => CpqConfigurationRule, (rule) => rule.product)
  rules: CpqConfigurationRule[];
}
