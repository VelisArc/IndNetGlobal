import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PUNCHOUT_RETURN_STATUSES = [
  'draft',
  'sent',
  'acknowledged',
  'rejected',
] as const;
export type PunchoutReturnStatus = (typeof PUNCHOUT_RETURN_STATUSES)[number];

/**
 * The return message handed back to the buyer system once a session is
 * returned. `payload` is the exact protocol payload generated for the buyer.
 */
@Entity('punchout_returns')
@Check(
  'CHK_punchout_return_status',
  "status IN ('draft','sent','acknowledged','rejected')",
)
@Check('CHK_punchout_return_counts', 'item_count >= 0 AND total_amount >= 0')
@Index('UQ_punchout_return_number', ['organization_id', 'return_number'], {
  unique: true,
})
@Index('IDX_punchout_return_session', ['organization_id', 'session_id'])
@Index('IDX_punchout_return_status', ['organization_id', 'status'])
export class PunchoutReturn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  return_number: string;

  @Column('uuid')
  session_id: string;

  @Column({ length: 16, default: 'cxml' })
  protocol: string;

  /** Buyer identity the return is addressed to. */
  @Column({ length: 120 })
  buyer_identity: string;

  @Column({ length: 500 })
  return_url: string;

  @Column({ length: 120, default: '' })
  requester_id: string;

  @Column({ type: 'integer', default: 0 })
  item_count: number;

  @Column({ type: 'numeric', precision: 16, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: PunchoutReturnStatus;

  /** Serialised protocol payload; OCI fields or cXML body. */
  @Column({ type: 'text', default: '' })
  payload: string;

  @Column({ type: 'text', default: '' })
  response_note: string;

  @Column({ type: Date, nullable: true })
  sent_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}