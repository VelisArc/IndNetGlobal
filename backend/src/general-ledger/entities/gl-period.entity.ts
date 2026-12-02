import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type GlPeriodStatus = 'open' | 'closing' | 'closed' | 'locked';

/** An accounting period - controls which dates journal entries may post to. */
@Entity('gl_periods')
@Index(['organizationId'])
@Index(['organizationId', 'start_date', 'end_date'], { unique: true })
@Index(['organizationId', 'status'])
export class GlPeriod {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 20 })
  code!: string;

  @Column({ type: Date, name: 'start_date' })
  startDate!: Date;

  @Column({ type: Date, name: 'end_date' })
  endDate!: Date;

  @Column({ type: 'varchar', name: 'status', length: 20, default: 'open' })
  status!: GlPeriodStatus;

  @Column({ default: false })
  isAdjustmentPeriod!: boolean;

  @Column({ name: 'closed_by', length: 100, nullable: true })
  closedBy?: string | null;

  @Column({ type: 'timestamptz', name: 'closed_at', nullable: true })
  closedAt?: Date | null;

  @Column({ type: 'timestamptz', name: 'created_at', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}
