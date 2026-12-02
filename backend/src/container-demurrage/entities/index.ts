import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ContainerStatus =
  | 'in_transit'
  | 'discharged'
  | 'on_dwell'
  | 'gate_out'
  | 'returned'
  | 'closed';
export type ChargeType = 'demurrage' | 'detention';
export type AccrualStatus = 'accrued' | 'waived' | 'billed';

/** An import/export container with its free-time and per-diem terms. */
@Entity('containers')
@Index(['organizationId'])
@Index(['organizationId', 'number'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'lastFreeDay'])
export class Container {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  number!: string;

  @Column({ type: 'varchar', length: 20, default: '40HC' })
  type!: string;

  @Column({ name: 'booking_ref', length: 120, nullable: true })
  bookingRef?: string | null;

  @Column({ name: 'shipment_ref', length: 120, nullable: true })
  shipmentRef?: string | null;

  @Column({ length: 120, nullable: true })
  port?: string | null;

  @Column({ length: 120, nullable: true })
  terminal?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'in_transit' })
  status!: ContainerStatus;

  @Column({ name: 'free_time_days', default: 5 })
  freeTimeDays!: number;

  @Column({ name: 'last_free_day', type: Date, nullable: true })
  lastFreeDay?: string | null;

  @Column({ name: 'demurrage_rate_per_day', type: 'decimal', precision: 12, scale: 2, default: 0 })
  demurrageRatePerDay!: number;

  @Column({ name: 'detention_rate_per_day', type: 'decimal', precision: 12, scale: 2, default: 0 })
  detentionRatePerDay!: number;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A terminal/gate milestone that drives the free-time clock. */
@Entity('container_events')
@Index(['organizationId'])
@Index(['organizationId', 'containerId'])
export class ContainerEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'container_id', type: 'uuid' })
  containerId!: string;

  @Column({ name: 'event_type', type: 'varchar', length: 30 })
  eventType!: 'discharge' | 'gate_in' | 'gate_out' | 'empty_return' | 'hold' | 'available';

  @Column({ length: 120, nullable: true })
  location?: string | null;

  @Column({ name: 'occurred_at', type: Date })
  occurredAt!: Date;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** A computed or posted demurrage/detention charge line. */
@Entity('demurrage_accruals')
@Index(['organizationId'])
@Index(['organizationId', 'containerId'])
@Index(['organizationId', 'status'])
export class DemurrageAccrual {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'container_id', type: 'uuid' })
  containerId!: string;

  @Column({ name: 'charge_type', type: 'varchar', length: 20 })
  chargeType!: ChargeType;

  @Column({ name: 'free_days', default: 0 })
  freeDays!: number;

  @Column({ name: 'billable_days', default: 0 })
  billableDays!: number;

  @Column({ name: 'rate_per_day', type: 'decimal', precision: 12, scale: 2, default: 0 })
  ratePerDay!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  amount!: number;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'accrued' })
  status!: AccrualStatus;

  @Column({ name: 'as_of', type: Date })
  asOf!: string;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
