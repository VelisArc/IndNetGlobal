import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { GroupBuyParticipant } from './group-buy-participant.entity';

export enum GroupBuyStatus {
  DRAFT = 'draft',
  OPEN = 'open',
  FORMING = 'forming',
  COMMITTED = 'committed',
  ORDERED = 'ordered',
  DELIVERING = 'delivering',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
}

export enum GroupBuyType {
  VOLUME_DISCOUNT = 'volume_discount',
  TIERED_PRICING = 'tiered_pricing',
  FREE_SHIPPING = 'free_shipping',
  CUSTOM = 'custom',
}

@Entity('group_buys')
@Index(['organization_id', 'status'])
@Index(['product_id', 'status'])
@Index(['status', 'created_at'])
@Index(['organizer_organization_id', 'status'])
export class GroupBuy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid' })
  @Index()
  organizer_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizer_organization_id' })
  organizerOrganization: Organization;

  @Column({ type: 'simple-enum', enum: GroupBuyStatus, default: GroupBuyStatus.DRAFT })
  @Index()
  status: GroupBuyStatus;

  @Column({ type: 'simple-enum', enum: GroupBuyType })
  group_buy_type: GroupBuyType;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  base_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  target_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  minimum_price: number;

  @Column({ type: 'int', default: 1 })
  min_participants: number;

  @Column({ type: 'int', nullable: true })
  max_participants: number;

  @Column({ type: 'int', default: 1 })
  min_quantity_per_participant: number;

  @Column({ type: 'int', nullable: true })
  max_quantity_per_participant: number;

  @Column({ type: 'simple-json', nullable: true })
  pricing_tiers: Array<{
    min_quantity: number;
    max_quantity?: number;
    price: number;
    discount_percent: number;
    label: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  volume_discounts: Array<{
    threshold: number;
    discount_percent: number;
    applies_to: 'all' | 'incremental';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  shipping: {
    free_shipping_threshold?: number;
    shipping_cost_per_unit?: number;
    shipping_regions?: string[];
    estimated_delivery_days?: number;
  };

  @Column({ type: Date, nullable: true })
  opens_at: Date;

  @Column({ type: Date, nullable: true })
  closes_at: Date;

  @Column({ type: Date, nullable: true })
  commitment_deadline: Date;

  @Column({ type: Date, nullable: true })
  order_deadline: Date;

  @Column({ type: Date, nullable: true })
  expected_delivery_date: Date;

  @Column({ type: 'boolean', default: true })
  allow_partial_fulfillment: boolean;

  @Column({ type: 'boolean', default: false })
  require_payment_upfront: boolean;

  @Column({ type: 'simple-json', nullable: true })
  payment_terms: {
    deposit_percent?: number;
    payment_method?: string[];
    escrow?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  participant_rewards: {
    early_bird_discount_percent?: number;
    early_bird_cutoff?: string;
    referrer_bonus_percent?: number;
    volume_bonus_thresholds?: Array<{
      quantity: number;
      bonus_percent: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  supplier_terms: {
    supplier_organization_id?: string;
    supplier_confirmed: boolean;
    supplier_confirmed_at?: string;
    lead_time_days?: number;
    moq?: number;
    payment_terms?: string;
  };

  @Column({ type: 'int', default: 0 })
  participant_count: number;

  @Column({ type: 'int', default: 0 })
  committed_participant_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  committed_quantity: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  current_discount_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_savings: number;

  @Column({ type: 'simple-json', nullable: true })
  current_pricing: {
    effective_price: number;
    discount_percent: number;
    tier_reached?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => GroupBuyParticipant, (participant) => participant.groupBuy)
  participants: GroupBuyParticipant[];
}