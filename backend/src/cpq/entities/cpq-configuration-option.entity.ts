import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { CpqProductConfiguration } from './cpq-product-configuration.entity';
import { CpqOptionConstraint } from './cpq-option-constraint.entity';

/**
 * A selectable option within an option group of a configurable product
 * (e.g. "8 GB RAM" within the "Memory" group). Each option carries a price
 * adjustment and may have constraints governing which other options it can
 * be combined with.
 */
@Entity('cpq_configuration_options')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'group_code'])
export class CpqConfigurationOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  product_id: string;

  @ManyToOne(() => CpqProductConfiguration, (p) => p.options)
  product: CpqProductConfiguration;

  @Column({ type: 'varchar', length: 80, nullable: false })
  group_code: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  group_name: string;

  @Column({ type: 'varchar', length: 80, nullable: false })
  code: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column('numeric', { precision: 16, scale: 2, default: 0 })
  price_adjustment: number;

  @Column({ type: 'int', nullable: false, default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column('simple-array', { nullable: true })
  tags: string[];

  @Column('jsonb', { nullable: true })
  attributes: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CpqOptionConstraint, (c) => c.option)
  constraints: CpqOptionConstraint[];
}
