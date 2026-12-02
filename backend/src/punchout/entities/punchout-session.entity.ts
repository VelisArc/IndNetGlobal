import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { PunchoutProtocol } from './punchout-endpoint.entity';

export const PUNCHOUT_SESSION_STATUSES = [
  'open',
  'browsing',
  'returned',
  'expired',
  'cancelled',
] as const;
export type PunchoutSessionStatus = (typeof PUNCHOUT_SESSION_STATUSES)[number];

/**
 * One punchout round trip. A session is opened by the buyer's system, browsed
 * by a requester, and closed by returning the basket to the buyer.
 */
@Entity('punchout_sessions')
@Check(
  'CHK_punchout_session_status',
  "status IN ('open','browsing','returned','expired','cancelled')",
)
@Check(
  'CHK_punchout_session_counts',
  'item_count >= 0 AND total_amount >= 0',
)
@Index('UQ_punchout_session_number', ['organization_id', 'session_number'], {
  unique: true,
})
@Index('UQ_punchout_session_token', ['session_token'], { unique: true })
@Index('IDX_punchout_session_org_status', [
  'organization_id',
  'status',
  'expires_at',
])
@Index('IDX_punchout_session_endpoint', ['organization_id', 'endpoint_id'])
export class PunchoutSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  session_number: string;

  /** Correlation token shared with the buyer system. */
  @Column({ length: 64 })
  session_token: string;

  @Column('uuid')
  endpoint_id: string;

  @Column({ type: 'varchar', length: 16, default: 'cxml' })
  protocol: PunchoutProtocol;

  /** Requester identity supplied by the buyer payload. */
  @Column({ length: 120 })
  requester_id: string;

  @Column({ length: 200, default: '' })
  requester_name: string;

  @Column({ length: 200, default: '' })
  cost_centre: string;

  @Column({ length: 40, default: '' })
  unique_interface_id: string;

  @Column({ type: Date })
  opened_at: Date;

  @Column({ type: Date })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  browsed_at: Date | null;

  @Column({ type: Date, nullable: true })
  returned_at: Date | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  item_count: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 16, default: 'open' })
  status: PunchoutSessionStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}