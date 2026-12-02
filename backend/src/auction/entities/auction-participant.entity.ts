import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PARTICIPANT_STATUSES = [
  'invited',
  'registered',
  'approved',
  'rejected',
  'withdrawn',
] as const;
export type ParticipantStatus = (typeof PARTICIPANT_STATUSES)[number];

@Entity('auction_participants')
@Check(
  'CHK_participant_status',
  "status IN ('invited','registered','approved','rejected','withdrawn')",
)
@Index('UQ_auction_participant', ['auction_id', 'supplier_id'], {
  unique: true,
})
@Index('IDX_participant_auction_status', ['auction_id', 'status'])
export class AuctionParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  auction_id: string;

  /** Supplier organization on the platform (if linked). */
  @Column({ length: 36, nullable: true })
  supplier_id: string | null;

  /** Platform user receiving in-app notifications for this participant. */
  @Column('uuid', { nullable: true })
  user_id: string | null;

  @Column({ length: 240 })
  supplier_name: string;

  @Column({ length: 255 })
  contact_email: string;

  @Column({ type: 'varchar', length: 24, default: 'invited' })
  status: ParticipantStatus;

  /** Proxy bid ceiling: the engine auto-bids up to this unit price. */
  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  max_auto_bid: number | null;

  @Column({ type: Date, nullable: true })
  registered_at: Date | null;

  @Column('uuid', { nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
