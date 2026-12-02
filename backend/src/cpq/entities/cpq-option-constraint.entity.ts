import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { CpqConfigurationOption } from './cpq-configuration-option.entity';

/**
 * A pairwise constraint between two configuration options. Used to express
 * compatibility (requires/forbids) and substitution relationships at the
 * option level, independent of the higher-level rule engine.
 */
@Entity('cpq_option_constraints')
@Index(['organization_id', 'option_id'])
@Index(['organization_id', 'constraint_type'])
export class CpqOptionConstraint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'uuid', nullable: false })
  option_id: string;

  @ManyToOne(() => CpqConfigurationOption, (o) => o.constraints)
  option: CpqConfigurationOption;

  @Column({ type: 'uuid', nullable: false })
  target_option_id: string;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: false,
    default: 'compatibility',
  })
  constraint_type: string;

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
