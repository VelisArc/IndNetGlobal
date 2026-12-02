import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from './customer.entity';

export const HEALTH_SNAPSHOT_STATUSES = ['healthy', 'at_risk', 'critical', 'unknown'] as const;
export type HealthSnapshotStatus = (typeof HEALTH_SNAPSHOT_STATUSES)[number];

@Entity('cs_customer_health_snapshots')
@Index(['customer_id'])
@Index(['snapshot_date'])
@Index(['status'])
export class CustomerHealthSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  customer_id: string;

  @Column({ type: Date })
  snapshot_date: Date;

  @Column({ type: 'int' })
  health_value: number;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'unknown',
  })
  status: HealthSnapshotStatus;

  @Column({ type: 'text', default: '' })
  factors: string;

  @Column({ type: 'text', default: '' })
  recommendations: string;

  @Column({ type: 'boolean', default: false })
  is_alert: boolean;

  @Column({ type: 'text', default: '' })
  alert_message: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  generated_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Customer, (customer) => customer.healthSnapshots, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;
}
