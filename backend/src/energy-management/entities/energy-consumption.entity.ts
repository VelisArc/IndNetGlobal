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
import { EnergyMeter } from './energy-meter.entity';

/**
 * Periodic energy consumption readings. Each reading is tied to a meter and a
 * billing/measurement period. These feed carbon-emission calculations.
 */
@Entity('energy_consumption')
@Index(['organization_id', 'meter_id', 'period_start'])
@Index(['organization_id', 'recorded_at'])
@Index(['meter_id', 'period_start'], { unique: true })
export class EnergyConsumption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  meter_id: string;

  @ManyToOne(() => EnergyMeter)
  @JoinColumn({ name: 'meter_id' })
  meter: EnergyMeter;

  /** Start of the measurement period. */
  @Column({ type: Date })
  period_start: Date;

  /** End of the measurement period. */
  @Column({ type: Date })
  period_end: Date;

  /** Quantity consumed in the meter's unit. */
  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  /** Cost incurred for this period (in org currency). */
  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  cost: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: true })
  is_estimated: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
