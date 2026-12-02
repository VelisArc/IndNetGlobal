import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type EnergyType =
  | 'electricity'
  | 'natural_gas'
  | 'diesel'
  | 'petrol'
  | 'coal'
  | 'solar'
  | 'wind'
  | 'biomass'
  | 'steam'
  | 'other';
export type EnergyScope = 1 | 2 | 3;
export type TargetStatus = 'draft' | 'active' | 'achieved' | 'retired';

/** A metered energy source with its native unit and renewable classification. */
@Entity('energy_meters')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class EnergyMeter {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', name: 'energy_type', length: 20 })
  energyType!: EnergyType;

  @Column({ length: 16, default: 'kWh' })
  unit!: string;

  @Column({ length: 200, nullable: true })
  location?: string | null;

  @Column({ name: 'is_renewable', default: false })
  isRenewable!: boolean;

  @Column({ type: 'varchar', length: 10, default: 'active' })
  status!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A periodic consumption reading with its own emission factor and scope. */
@Entity('energy_readings')
@Index(['organizationId'])
@Index(['organizationId', 'meterId'])
@Index(['organizationId', 'period'])
export class EnergyReading {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'meter_id', type: 'uuid' })
  meterId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  consumption!: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  cost!: number;

  @Column({ name: 'emission_factor', type: 'decimal', precision: 14, scale: 6, default: 0 })
  emissionFactor!: number;

  @Column({ type: 'int', default: 2 })
  scope!: EnergyScope;

  @Column({ type: 'varchar', length: 40, default: 'manual' })
  source!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An absolute reduction target measured against a baseline period. */
@Entity('energy_targets')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class EnergyTarget {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ name: 'baseline_period', length: 7 })
  baselinePeriod!: string;

  @Column({ name: 'baseline_value', type: 'decimal', precision: 18, scale: 3 })
  baselineValue!: number;

  @Column({ name: 'target_value', type: 'decimal', precision: 18, scale: 3 })
  targetValue!: number;

  @Column({ name: 'target_year', type: 'int' })
  targetYear!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: TargetStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle timeline for meters, readings and targets. */
@Entity('energy_events')
@Index(['organizationId'])
@Index(['organizationId', 'meterId'])
export class EnergyEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'meter_id', type: 'uuid', nullable: true })
  meterId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}