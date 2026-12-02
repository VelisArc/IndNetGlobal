import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const AUCTION_TYPES = ['reverse', 'forward'] as const;
export type AuctionType = (typeof AUCTION_TYPES)[number];

export const AUCTION_STATUSES = [
  'draft',
  'scheduled',
  'live',
  'extended',
  'closed',
  'awarded',
  'cancelled',
] as const;
export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

export interface AuctionSettings {
  /** Hide supplier identity from other bidders while the auction is live. */
  anonymous_bids: boolean;
  /** Allow participants to set a proxy (auto) maximum bid. */
  auto_bid_enabled: boolean;
  /** Show live rank to participants, or only "outbid / leading" flags. */
  rank_display: 'rank' | 'flag';
  /** Minimum percentage drop required vs current best bid (reverse auctions). */
  min_bid_decrement_pct: number;
}

export const DEFAULT_AUCTION_SETTINGS: AuctionSettings = {
  anonymous_bids: true,
  auto_bid_enabled: true,
  rank_display: 'rank',
  min_bid_decrement_pct: 0.5,
};

@Entity('auctions')
@Check('CHK_auction_type', "type IN ('reverse','forward')")
@Check(
  'CHK_auction_status',
  "status IN ('draft','scheduled','live','extended','closed','awarded','cancelled')",
)
@Index('UQ_auction_number', ['organization_id', 'auction_number'], {
  unique: true,
})
@Index('IDX_auction_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_auction_ends_at', ['ends_at'])
export class Auction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  auction_number: string;

  @Column({ length: 240 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 10, default: 'reverse' })
  type: AuctionType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: AuctionStatus;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date })
  starts_at: Date;

  @Column({ type: Date })
  ends_at: Date;

  /** Ends-at before any anti-sniping extensions, kept for auditability. */
  @Column({ type: Date, nullable: true })
  original_ends_at: Date | null;

  @Column({ type: 'int', default: 0 })
  extension_count: number;

  /** If a bid lands inside this window before ends_at, the auction extends. */
  @Column({ type: 'int', default: 2 })
  anti_sniping_minutes: number;

  @Column({ type: 'int', default: 5 })
  max_extensions: number;

  /** Total reserve price; winning total must not exceed it (reverse auctions). */
  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  reserve_price: number | null;

  @Column({ length: 120, default: 'Net 30' })
  payment_terms: string;

  @Column({ length: 40, default: 'DAP' })
  incoterms: string;

  @Column({ type: 'simple-json', default: '[]' })
  invited_supplier_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  invited_emails: string[];

  @Column({
    type: 'simple-json',
    default: JSON.stringify(DEFAULT_AUCTION_SETTINGS),
  })
  settings: AuctionSettings;

  /** Optional link back to the sourcing RFX this auction was created from. */
  @Column('uuid', { nullable: true })
  rfx_id: string | null;

  @Column('uuid', { nullable: true })
  awarded_bid_id: string | null;

  @Column('uuid', { nullable: true })
  awarded_participant_id: string | null;

  @Column({ type: Date, nullable: true })
  published_at: Date | null;

  @Column({ type: Date, nullable: true })
  awarded_at: Date | null;

  @Column({ type: Date, nullable: true })
  closed_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
