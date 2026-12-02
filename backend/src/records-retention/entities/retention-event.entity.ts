import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const RETENTION_EVENT_TYPES = [
  'policy_created',
  'policy_activated',
  'record_registered',
  'hold_placed',
  'hold_extended',
  'hold_released',
  'disposal_run',
  'record_archived',
  'record_disposed',
] as const;
export type RetentionEventType = (typeof RETENTION_EVENT_TYPES)[number];

/** Append-only compliance timeline for policies, records and holds. */
@Entity('retention_events')
@Check(
  'CHK_retention_event_type',
  "event_type IN ('policy_created','policy_activated','record_registered','hold_placed','hold_extended','hold_released','disposal_run','record_archived','record_disposed')",
)
@Index('IDX_retention_event_org', ['organization_id', 'created_at'])
@Index('IDX_retention_event_record', ['organization_id', 'record_id'])
export class RetentionEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  record_id: string | null;

  @Column({ type: 'varchar', length: 24 })
  event_type: RetentionEventType;

  @Column({ length: 240, default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
