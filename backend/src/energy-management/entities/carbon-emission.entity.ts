import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Calculated carbon-equivalent (CO2e) emissions derived from energy
 * consumption using emission factors per fuel type and region.
 */
@Entity('carbon_emissions')
@Index(['organization_id', 'period_start'])
@Index(['organization_id', 'scope'])
@Index(['organization_id', 'calculated_at'])
export class CarbonEmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  /** Emission scope per GHG Protocol: 1 (direct), 2 (indirect energy), 3 (value chain). */
  @Column({ type: 'int', default: 2 })
  scope: number;

  /** Period covered. */
  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  /** CO2e emitted in kilograms. */
  @Column({ type: 'decimal', precision: 18, scale: 4 })
  co2e_kg: number;

  /** Emission factor used (kg CO2e per unit). */
  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  emission_factor: number;

  /** Fuel/energy type the factor applies to. */
  @Column({ length: 50 })
  fuel_type: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
