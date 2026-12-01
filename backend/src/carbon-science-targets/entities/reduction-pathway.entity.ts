import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A yearly point on the reduction pathway from base year to target year,
 * tracking projected vs actual emissions to show whether the organization is
 * on track to meet its science-based target.
 */
@Entity('carbon_reduction_pathways')
@Index(['organization_id', 'target_id'])
@Index(['organization_id', 'year'])
@Index(['created_at'])
export class ReductionPathway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  target_id: string;

  @Column({ type: 'int' })
  year: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  projected_emission_tco2e: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  actual_emission_tco2e: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  variance_percent: number;

  @Column({ type: 'text', nullable: true })
  on_track: string;

  @Column({ type: 'simple-json', nullable: true })
  initiatives: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
