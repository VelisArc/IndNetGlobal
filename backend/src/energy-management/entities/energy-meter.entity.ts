import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

/**
 * Energy meters / sensors that measure consumption for a site, facility, or
 * cost center. Each meter belongs to an organization and can be tied to a
 * geographic location.
 */
@Entity('energy_meters')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'meter_type'])
export class EnergyMeter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** Meter type: 'electricity', 'gas', 'water', 'diesel', 'solar', 'other'. */
  @Column({ length: 50 })
  meter_type: string;

  /** Unit of measure: 'kWh', 'MWh', 'therm', 'm3', 'gallon', 'liters'. */
  @Column({ length: 30 })
  unit: string;

  /** Site / facility where the meter is installed. */
  @Column({ length: 200, nullable: true })
  site: string;

  @Column({ length: 50, default: 'active' })
  status: string; // active, inactive, maintenance, decommissioned

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
