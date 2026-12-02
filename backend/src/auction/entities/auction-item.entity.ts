import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('auction_items')
@Index('IDX_auction_item_auction', ['auction_id', 'position'])
export class AuctionItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  auction_id: string;

  @Column({ length: 240 })
  name: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ type: 'text', default: '' })
  specification: string;

  @Column({ type: 'decimal', precision: 16, scale: 4 })
  quantity: number;

  @Column({ length: 20, default: 'pcs' })
  unit: string;

  /** Buyer's target unit price (informational). */
  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  target_unit_price: number | null;

  /** Minimum acceptable unit price; bids below this are rejected. */
  @Column({ type: 'decimal', precision: 16, scale: 2, nullable: true })
  floor_unit_price: number | null;

  @Column({ type: 'int', default: 0 })
  position: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
