import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const AUCTION_EVENT_TYPES = [
  'created',
  'updated',
  'published',
  'started',
  'extended',
  'bid_placed',
  'bid_outbid',
  'bid_withdrawn',
  'participant_invited',
  'participant_approved',
  'participant_rejected',
  'closed',
  'awarded',
  'cancelled',
] as const;
export type AuctionEventType = (typeof AUCTION_EVENT_TYPES)[number];

@Entity('auction_events')
@Index('IDX_auction_event_auction', ['auction_id', 'created_at'])
@Index('IDX_auction_event_type', ['auction_id', 'event_type'])
export class AuctionEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  auction_id: string;

  @Column({ type: 'varchar', length: 40 })
  event_type: AuctionEventType;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @Column('uuid', { nullable: true })
  participant_id: string | null;

  @Column('uuid', { nullable: true })
  bid_id: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  payload: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
