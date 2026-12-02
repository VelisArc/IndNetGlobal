import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum AuctionType {
  ENGLISH = 'english',           // Ascending price
  DUTCH = 'dutch',               // Descending price
  SEALED_BID = 'sealed_bid',     // Sealed bid
  VICKREY = 'vickrey',           // Second-price sealed bid
  REVERSE = 'reverse',           // Reverse auction (buyers bid down)
  PENNY = 'penny',               // Penny auction
}

export enum AuctionStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  LIVE = 'live',
  PAUSED = 'paused',
  ENDED = 'ended',
  CANCELLED = 'cancelled',
  SETTLED = 'settled',
  DISPUTED = 'disputed',
}

export enum BidStatus {
  ACTIVE = 'active',
  OUTBID = 'outbid',
  WON = 'won',
  LOST = 'lost',
  WITHDRAWN = 'withdrawn',
  INVALID = 'invalid',
}

export enum GroupBuyStatus {
  FORMING = 'forming',
  ACTIVE = 'active',
  SUCCESS = 'success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  SETTLED = 'settled',
}

export enum DynamicPricingRuleType {
  VOLUME_DISCOUNT = 'volume_discount',
  TIME_BASED = 'time_based',
  DEMAND_BASED = 'demand_based',
  COMPETITOR_BASED = 'competitor_based',
  INVENTORY_BASED = 'inventory_based',
  LOYALTY_BASED = 'loyalty_based',
  CUSTOM = 'custom',
}

@Entity('mkt_adv_auctions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['status', 'start_time', 'end_time'])
export class Auction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'simple-enum', enum: AuctionType })
  type: AuctionType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: AuctionStatus, default: AuctionStatus.DRAFT })
  status: AuctionStatus;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  starting_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  reserve_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  buy_now_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  current_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  min_increment: number;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'int', default: 1 })
  lot_size: number;

  @Column({ type: Date })
  start_time: Date;

  @Column({ type: Date })
  end_time: Date;

  @Column({ type: 'int', nullable: true })
  extension_minutes: number;

  @Column({ type: 'int', default: 0 })
  extension_count: number;

  @Column({ type: 'int', default: 3 })
  max_extensions: number;

  @Column({ type: 'simple-json', nullable: true })
  bidder_requirements: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  terms_and_conditions: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @Column({ type: Date, nullable: true })
  ended_at: Date;

  @Column({ type: 'uuid', nullable: true })
  winner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'winner_id' })
  winner: User;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  winning_price: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => AuctionBid, (b) => b.auction)
  bids: AuctionBid[];
}

@Entity('mkt_adv_auction_bids')
@Index(['auction_id', 'status'])
@Index(['auction_id', 'amount'])
@Index(['bidder_id', 'created_at'])
export class AuctionBid {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  auction_id: string;

  @ManyToOne(() => Auction)
  @JoinColumn({ name: 'auction_id' })
  auction: Auction;

  @Column({ type: 'uuid' })
  bidder_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'bidder_id' })
  bidder: User;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'simple-enum', enum: BidStatus, default: BidStatus.ACTIVE })
  status: BidStatus;

  @Column({ type: 'boolean', default: false })
  is_proxy: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  proxy_max_amount: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

@Entity('mkt_adv_group_buys')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
@Index(['status', 'end_time'])
export class GroupBuy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'simple-enum', enum: GroupBuyStatus, default: GroupBuyStatus.FORMING })
  status: GroupBuyStatus;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  target_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  list_price: number;

  @Column({ type: 'int' })
  min_quantity: number;

  @Column({ type: 'int', nullable: true })
  max_quantity: number;

  @Column({ type: 'int', default: 0 })
  current_quantity: number;

  @Column({ type: 'int', default: 0 })
  participant_count: number;

  @Column({ type: Date })
  start_time: Date;

  @Column({ type: Date })
  end_time: Date;

  @Column({ type: 'simple-json', nullable: true })
  tiered_pricing: Array<{
    min_qty: number;
    price: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  participant_rewards: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: Date, nullable: true })
  settled_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => GroupBuyParticipant, (p) => p.groupBuy)
  participants: GroupBuyParticipant[];
}

@Entity('mkt_adv_group_buy_participants')
@Index(['group_buy_id', 'status'])
@Index(['user_id', 'created_at'])
export class GroupBuyParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  group_buy_id: string;

  @ManyToOne(() => GroupBuy)
  @JoinColumn({ name: 'group_buy_id' })
  groupBuy: GroupBuy;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  committed_price: number;

  @Column({ type: 'simple-enum', enum: ['committed', 'confirmed', 'cancelled', 'fulfilled'], default: 'committed' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('dynamic_pricing_rules')
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'category_id'])
@Index(['organization_id', 'supplier_id'])
export class DynamicPricingRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: DynamicPricingRuleType })
  type: DynamicPricingRuleType;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  category_id: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'simple-json' })
  conditions: Record<string, any>;

  @Column({ type: 'simple-json' })
  actions: Record<string, any>;

  @Column({ type: Date, nullable: true })
  valid_from: Date;

  @Column({ type: Date, nullable: true })
  valid_to: Date;

  @Column({ type: 'simple-json', nullable: true })
  schedule: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('price_quotes')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['buyer_id', 'created_at'])
export class PriceQuote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: 'uuid' })
  buyer_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'buyer_id' })
  buyer: Organization;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  unit_price: number;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  total_price: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  discount_percentage: number;

  @Column({ type: 'simple-enum', enum: ['pending', 'accepted', 'rejected', 'expired', 'countered'], default: 'pending' })
  status: string;

  @Column({ type: Date, nullable: true })
  valid_until: Date;

  @Column({ type: Date, nullable: true })
  responded_at: Date;

  @Column({ type: 'uuid', nullable: true })
  responded_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'responded_by' })
  responder: User;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  applied_rules: string[];

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('marketplace_promotions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['status', 'start_date', 'end_date'])
export class MarketplacePromotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: [
      'percentage_discount',
      'fixed_discount',
      'buy_x_get_y',
      'free_shipping',
      'bundle_discount',
      'loyalty_bonus',
      'first_order_discount',
      'volume_discount',
      'flash_sale',
      'clearance',
    ],
  })
  type: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ['draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled'], default: 'draft' })
  status: string;

  @Column({ type: 'simple-json' })
  discount_config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  applicable_products: string[];

  @Column({ type: 'simple-json', nullable: true })
  applicable_categories: string[];

  @Column({ type: 'simple-json', nullable: true })
  applicable_suppliers: string[];

  @Column({ type: 'simple-json', nullable: true })
  target_buyers: string[];

  @Column({ type: 'simple-json', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: Date })
  start_date: Date;

  @Column({ type: Date })
  end_date: Date;

  @Column({ type: 'int', nullable: true })
  max_uses: number;

  @Column({ type: 'int', default: 0 })
  current_uses: number;

  @Column({ type: 'int', nullable: true })
  max_uses_per_buyer: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
