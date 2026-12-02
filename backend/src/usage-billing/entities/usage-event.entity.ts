import {
  Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn,
} from 'typeorm';

/** Idempotent usage event keyed by a caller-supplied event_id per org. */
@Entity('usage_events')
@Check('CHK_usage_event_quantity', 'quantity > 0')
@Index('UQ_usage_event_id', ['organization_id', 'event_id'], { unique: true })
@Index('IDX_usage_event_meter_time', ['organization_id', 'meter_id', 'occurred_at'])
@Index('IDX_usage_event_subject', ['organization_id', 'subject_type', 'subject_id'])
export class UsageEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  event_id: string;

  @Column('uuid')
  meter_id: string;

  @Column({ length: 24, default: 'organization' })
  subject_type: string;

  @Column('uuid')
  subject_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: Date })
  occurred_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;
}
