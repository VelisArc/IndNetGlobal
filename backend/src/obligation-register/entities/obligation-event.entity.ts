import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Append-only audit timeline for an obligation. Never update or delete rows. */
@Entity('obligation_events')
@Index('IDX_obligation_event_obligation', ['organization_id', 'obligation_id', 'created_at'])
export class ObligationEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  obligation_id: string;

  /** created | status_changed | evidence_added | evidence_verified | escalated | breached | scanned | updated */
  @Column({ length: 40 })
  event_type: string;

  @Column({ length: 120, nullable: true })
  actor_user_id: string;

  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;
}
