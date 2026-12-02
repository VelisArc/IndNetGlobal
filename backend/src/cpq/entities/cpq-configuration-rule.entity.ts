import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { CpqProductConfiguration } from './cpq-product-configuration.entity';

/**
 * A rule that governs valid product configurations. Rule types:
 *  - compatibility: option A requires option B (or forbids it)
 *  - requirement: selecting option A makes option B mandatory
 *  - exclusion: options A and B cannot coexist
 *  - substitution: selecting option A replaces option B
 * Rules are evaluated by the configuration engine whenever a buyer selects or
 * deselects an option, producing a list of violations and auto-applied fixes.
 */
@Entity('cpq_configuration_rules')
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'rule_type'])
export class CpqConfigurationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  product_id: string;

  @ManyToOne(() => CpqProductConfiguration, (p) => p.rules)
  product: CpqProductConfiguration;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: false,
    default: 'compatibility',
  })
  rule_type: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column('jsonb', { nullable: false })
  condition: Record<string, any>;

  @Column('jsonb', { nullable: false })
  action: Record<string, any>;

  @Column({ type: 'int', nullable: false, default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'varchar', length: 40, nullable: false, default: 'draft' })
  status: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
