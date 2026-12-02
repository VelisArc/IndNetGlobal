import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const IC_EVENT_TYPES = [
  'agreement_created',
  'agreement_activated',
  'agreement_suspended',
  'agreement_terminated',
  'price_rule_created',
  'price_rule_updated',
  'transaction_created',
  'transaction_confirmed',
  'transaction_disputed',
  'transaction_cancelled',
  'settlement_created',
  'settlement_confirmed',
  'settlement_paid',
  'elimination_posted',
] as const;
export type IcEventType = (typeof IC_EVENT_TYPES)[number];

/** Append-only intercompany timeline for agreements, transactions and settlements. */
@Entity('ic_events')
@Check(
  'CHK_ic_event_type',
  "event_type IN ('agreement_created','agreement_activated','agreement_suspended','agreement_terminated','price_rule_created','price_rule_updated','transaction_created','transaction_confirmed','transaction_disputed','transaction_cancelled','settlement_created','settlement_confirmed','settlement_paid','elimination_posted')",
)
@Index('IDX_ic_event_org', ['organization_id', 'created_at'])
@Index('IDX_ic_event_agreement', ['organization_id', 'agreement_id'])
@Index('IDX_ic_event_transaction', ['organization_id', 'transaction_id'])
export class IcEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  agreement_id: string | null;

  @Column('uuid', { nullable: true })
  transaction_id: string | null;

  @Column('uuid', { nullable: true })
  settlement_id: string | null;

  @Column({ type: 'varchar', length: 24 })
  event_type: IcEventType;

  @Column({ length: 240, default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}