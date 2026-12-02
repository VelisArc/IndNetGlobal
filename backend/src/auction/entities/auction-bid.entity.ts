import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const BID_STATUSES = [
  'active',
  'outbid',
  'winning',
  'rejected',
  'withdrawn',
] as const;
export type BidStatus = (typeof BID_STATUSES)[number];

@Entity('auction_bids')
@Check(
  'CHK_bid_status',
  "status IN ('active','outbid','winning','rejected','withdrawn')",
)
@Index('IDX_bid_auction_item', ['auction_id', 'item_id', 'unit_price'])
@Index('IDX_bid_auction_participant', ['auction_id', 'participant_id'])
@Index('IDX_bid_auction_status', ['auction_id', 'status'])
export class AuctionBid {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  auction_id: string;

  /** Null item_id = bid for the whole auction (all items). */
  @Column('uuid', { nullable: true })
  item_id: string | null;

  @Column('uuid')
  participant_id: string;

  @Column({ type: 'decimal', precision: 16, scale: 2 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  total_price: number;

  @Column({ type: 'decimal', precision: 16, scale: 4, nullable: true })
  quantity: number | null;

  /** True when placed automatically by the proxy-bid engine. */
  @Column({ default: false })
  is_auto: boolean;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: BidStatus;

  /** 1 = current best. Recomputed on every accepted bid. */
  @Column({ type: 'int', default: 0 })
  rank: number;

  @Column({ type: Date, default: () => 'CURRENT_TIMESTAMP' })
  placed_at: Date;

  /** SHA-256 of IP + user agent, for dispute forensics without storing PII. */
  @Column({ length: 64, nullable: true })
  ip_hash: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
