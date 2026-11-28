import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum PromotionType {
  DISCOUNT = 'discount',
  BOGO = 'bogo',
  BUNDLE = 'bundle',
  LOYALTY = 'loyalty',
  SEASONAL = 'seasonal',
  CLEARANCE = 'clearance',
  NEW_PRODUCT = 'new_product',
  CROSS_SELL = 'cross_sell',
  UPSELL = 'upsell',
  OTHER = 'other',
}

export enum PromotionStatus {
  PLANNED = 'planned',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum PromotionChannel {
  ONLINE = 'online',
  IN_STORE = 'in_store',
  MOBILE = 'mobile',
  EMAIL = 'email',
  SOCIAL_MEDIA = 'social_media',
  DIRECT_MAIL = 'direct_mail',
  TV = 'tv',
  RADIO = 'radio',
  PRINT = 'print',
  OMNICHANNEL = 'omnichannel',
}

@Entity('promotions')
@Index(['organization_id', 'promotion_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'start_date'])
@Index(['organization_id', 'end_date'])
export class Promotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  promotion_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PromotionType,
  })
  type: PromotionType;

  @Column({
    type: 'enum',
    enum: PromotionStatus,
    default: PromotionStatus.PLANNED,
  })
  status: PromotionStatus;

  @Column({
    type: 'enum',
    enum: PromotionChannel,
    default: PromotionChannel.OMNICHANNEL,
  })
  channel: PromotionChannel;

  @Column({ type: 'date' })
  @Index()
  start_date: Date;

  @Column({ type: 'date' })
  @Index()
  end_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category_name: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  promo_code: string;

  @Column({ type: 'int', nullable: true })
  max_uses_per_customer: number;

  @Column({ type: 'int', nullable: true })
  max_total_uses: number;

  @Column({ type: 'int', default: 0 })
  current_uses: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  budget: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  incremental_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  incremental_units: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  roi: number;

  @Column({ type: 'jsonb', nullable: true })
  target_segments: Array<{
    segment_id: string;
    segment_name: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_active(): boolean {
    const now = new Date();
    return this.status === PromotionStatus.ACTIVE &&
           new Date(this.start_date) <= now &&
           new Date(this.end_date) >= now;
  }

  get days_remaining(): number {
    const now = new Date();
    if (new Date(this.end_date) < now) return 0;
    const diffTime = new Date(this.end_date).getTime() - now.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }

  get utilization_percentage(): number {
    if (!this.max_total_uses || this.max_total_uses === 0) return 0;
    return (this.current_uses / this.max_total_uses) * 100;
  }
}