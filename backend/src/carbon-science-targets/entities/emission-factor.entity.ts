import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * An emission factor used to convert activity data into tCO2e. Maintained as
 * a library so carbon accounting stays auditable and reproducible.
 */
@Entity('carbon_emission_factors')
@Index(['organization_id', 'category', 'is_active'])
@Index(['organization_id', 'region'])
@Index(['created_at'])
export class EmissionFactor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 60 })
  category: string;

  @Column('decimal', { precision: 15, scale: 6 })
  factor_value: number;

  @Column({ length: 60, default: 'tCO2e_per_unit' })
  unit: string;

  @Column({ length: 100, nullable: true })
  source: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ type: 'int', nullable: true })
  year: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
