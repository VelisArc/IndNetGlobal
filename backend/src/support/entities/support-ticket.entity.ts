import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { SupportPriority } from './support-sla-policy.entity';

export const SUPPORT_CATEGORIES = [
  'billing',
  'orders',
  'technical',
  'account',
  'quality',
  'logistics',
  'other',
] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_TICKET_STATUSES = [
  'open',
  'pending',
  'awaiting_customer',
  'solved',
  'closed',
] as const;
export type SupportTicketStatus = (typeof SUPPORT_TICKET_STATUSES)[number];

export const SUPPORT_CHANNELS = ['workspace', 'email'] as const;
export type SupportChannel = (typeof SUPPORT_CHANNELS)[number];

/**
 * Statuses that are still consuming the resolution SLA clock. A ticket that is
 * 'solved' or 'closed' no longer accrues overdue time;
 */
export const UNRESOLVED_STATUSES = [
  'open',
  'pending',
  'awaiting_customer',
] as const;

/**
 * Migrated naming kept for parity with the SLA policy entity: the ticket
 * priorities are the source of truth, the SLA entity re-exports them for
 * policy rows;
 */
export type { SupportPriority };
export { SUPPORT_PRIORITIES } from './support-sla-policy.entity';

@Entity('support_tickets')
@Check(
  'CHK_support_ticket_category',
  "category IN ('billing','orders','technical','account','quality','logistics','other')",
)
@Check(
  'CHK_support_ticket_priority',
  "priority IN ('low','normal','high','urgent')",
)
@Check(
  'CHK_support_ticket_status',
  "status IN ('open','pending','awaiting_customer','solved','closed')",
)
@Check(
  'CHK_support_ticket_channel',
  "channel IN ('workspace','email')",
)
@Check(
  'CHK_support_ticket_csat',
  'csat_score IS NULL OR (csat_score >= 1 AND csat_score <= 5)',
)
/** Business key: human-friendly reference is unique inside one organization. */
@Index('UQ_support_ticket_number', ['organization_id', 'ticket_number'], {
  unique: true,
})
@Index('IDX_support_tickets_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_support_tickets_org_assignee', [
  'organization_id',
  'assigned_to_user_id',
  'status',
])
/** Drives the "first response overdue" queue in the platform console. */
@Index('IDX_support_tickets_first_response_due', [
  'status',
  'first_response_due_at',
])
export class SupportTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Requesting organization (the tenant that owns the ticket). */
  @Column()
  organization_id: string;

  @Column({ length: 40 })
  ticket_number: string;

  @Column({ length: 240 })
  subject: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'other' })
  category: SupportCategory;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: SupportPriority;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: SupportTicketStatus;

  @Column('uuid')
  requester_user_id: string;

  @Column('uuid', { nullable: true })
  assigned_to_user_id: string | null;

  /** Policy row used to compute the due timestamps at creation time. */
  @Column('uuid', { nullable: true })
  sla_policy_id: string | null;

  @Column({ type: Date, nullable: true })
  first_response_due_at: Date | null;

  @Column({ type: Date, nullable: true })
  resolution_due_at: Date | null;

  @Column({ type: Date, nullable: true })
  first_response_at: Date | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: 'int', nullable: true })
  csat_score: number | null;

  @Column({ length: 500, nullable: true })
  csat_comment: string | null;

  @Column({ type: 'varchar', length: 20, default: 'workspace' })
  channel: SupportChannel;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
