import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type TargetType = 'absolute' | 'intensity';
export type SBTiStatus = 'committed' | 'submitted' | 'validated' | 'achieved' | 'expired';

/**
 * A Science-Based Target (SBTi-aligned) for GHG reduction, with a base year,
 * target year and reduction percentage per scope.
 */
@Entity('carbon_science_based_targets')
@Index(['organization_id', 'scope'])
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class ScienceBasedTarget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  target_name: string;

  @Column({ length: 30, default: 'absolute' })
  target_type: TargetType;

  @Column({ length: 20 })
  scope: string;

  @Column({ type: 'int' })
  base_year: number;

  @Column({ type: 'int' })
  target_year: number;

  @Column('decimal', { precision: 6, scale: 2 })
  base_year_emission_tco2e: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, nullable: true })
  target_year_emission_tco2e: number;

  @Column('decimal', { precision: 6, scale: 2 })
  reduction_percent: number;

  @Column({ length: 20, default: 'committed' })
  status: SBTiStatus;

  @Column({ type: 'text', nullable: true })
  validation_reference: string;

  @Column({ type: 'text', nullable: true })
  commitment_letter_url: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
