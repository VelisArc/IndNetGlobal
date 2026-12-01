import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type OffsetStatus = 'available' | 'retired' | 'cancelled';

export type OffsetRegistry = 'gold_standard' | 'verra' | 'clean_development_mechanism' | 'other';

/**
 * A carbon offset project used to neutralize residual emissions. Tracks
 * registry, vintage year, volume and retirement status.
 */
@Entity('carbon_offset_projects')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'registry'])
@Index(['created_at'])
export class OffsetProject {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  project_name: string;

  @Column({ length: 50, default: 'verra' })
  registry: OffsetRegistry;

  @Column({ length: 200, nullable: true })
  project_id: string;

  @Column({ type: 'int' })
  vintage_year: number;

  @Column('decimal', { precision: 15, scale: 2 })
  volume_tco2e: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0 })
  price_per_tco2e: number;

  @Column({ length: 20, default: 'available' })
  status: OffsetStatus;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  retired_volume_tco2e: number;

  @Column({ type: 'text', nullable: true })
  location: string;

  @Column({ type: 'text', nullable: true })
  methodology: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
