import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const PUNCHOUT_EVENT_TYPES = [
  'endpoint_created',
  'endpoint_activated',
  'endpoint_suspended',
  'session_opened',
  'session_browsed',
  'item_added',
  'item_removed',
  'session_cancelled',
  'session_expired',
  'return_generated',
  'return_sent',
  'return_acknowledged',
  'return_rejected',
] as const;
export type PunchoutEventType = (typeof PUNCHOUT_EVENT_TYPES)[number];

/** Append-only punchout timeline for endpoints, sessions and returns. */
@Entity('punchout_events')
@Check(
  'CHK_punchout_event_type',
  "event_type IN ('endpoint_created','endpoint_activated','endpoint_suspended','session_opened','session_browsed','item_added','item_removed','session_cancelled','session_expired','return_generated','return_sent','return_acknowledged','return_rejected')",
)
@Index('IDX_punchout_event_org', ['organization_id', 'created_at'])
@Index('IDX_punchout_event_session', ['organization_id', 'session_id'])
@Index('IDX_punchout_event_endpoint', ['organization_id', 'endpoint_id'])
export class PunchoutEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  endpoint_id: string | null;

  @Column('uuid', { nullable: true })
  session_id: string | null;

  @Column('uuid', { nullable: true })
  return_id: string | null;

  @Column({ type: 'varchar', length: 24 })
  event_type: PunchoutEventType;

  @Column({ length: 240, default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}