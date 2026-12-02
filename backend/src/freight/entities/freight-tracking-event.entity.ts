import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Append-only movement ledger for a consignment. */
@Entity('freight_tracking_events')
@Index('IDX_freight_tracking_consignment', ['consignment_id', 'occurred_at'])
@Index('IDX_freight_tracking_org', ['organization_id', 'occurred_at'])
export class FreightTrackingEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  consignment_id: string;

  @Column({ length: 30, default: 'movement' })
  event_type: string;

  @Column({ length: 200, default: '' })
  location: string;

  @Column({ length: 500, default: '' })
  description: string;

  @Column({ type: Date })
  occurred_at: Date;

  @Column({ length: 200, default: '' })
  recorded_by_name: string;

  @CreateDateColumn()
  created_at: Date;
}