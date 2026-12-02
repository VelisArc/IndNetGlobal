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
import { PublicProductReview } from './public-product-review.entity';

export enum PublicListingStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  ACTIVE = 'active',
  PAUSED = 'paused',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  SOLD_OUT = 'sold_out',
}

export enum PublicProductType {
  PHYSICAL = 'physical',
  DIGITAL = 'digital',
  SERVICE = 'service',
  SUBSCRIPTION = 'subscription',
  COURSE = 'course',
  EVENT = 'event',
}

@Entity('public_products')
@Index(['organization_id', 'status'])
@Index(['category_id', 'status'])
@Index(['status', 'is_featured', 'created_at'])
@Index(['status', 'price'])
@Index(['status', 'rating_average'])
@Index(['slug'], { unique: true })
@Index(['sku'], { unique: true })
export class PublicProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  category_id: string;

  @Column({ type: 'uuid', nullable: true })
  brand_id: string;

  @Column({ type: 'uuid', nullable: true })
  internal_product_id: string;

  @ManyToOne(() => Product, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'internal_product_id' })
  internalProduct: Product;

  @Column({ type: 'simple-enum', enum: PublicListingStatus, default: PublicListingStatus.DRAFT })
  @Index()
  status: PublicListingStatus;

  @Column({ type: 'simple-enum', enum: PublicProductType, default: PublicProductType.PHYSICAL })
  product_type: PublicProductType;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 250, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  sku: string;

  @Column({ type: 'text', nullable: true })
  short_description: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  html_description: string;

  @Column({ type: 'simple-json', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  features: string[];

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  attributes: Array<{
    name: string;
    value: string;
    unit?: string;
    group?: string;
  }>;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  compare_at_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  cost_price: number;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  tax_inclusive: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tax_rate: number;

  @Column({ type: 'int', default: 0 })
  quantity: number;

  @Column({ type: 'int', default: 0 })
  reserved_quantity: number;

  @Column({ type: 'int', default: 0 })
  sold_quantity: number;

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'int', default: 0 })
  click_count: number;

  @Column({ type: 'int', default: 0 })
  favorite_count: number;

  @Column({ type: 'int', default: 0 })
  share_count: number;

  @Column({ type: 'int', default: 0 })
  inquiry_count: number;

  @Column({ type: 'int', default: 0 })
  order_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating_average: number;

  @Column({ type: 'int', default: 0 })
  rating_count: number;

  @Column({ type: 'simple-json', nullable: true })
  rating_distribution: {
    '5': number;
    '4': number;
    '3': number;
    '2': number;
    '1': number;
  };

  @Column({ type: 'boolean', default: false })
  is_featured: boolean;

  @Column({ type: 'boolean', default: false })
  is_bestseller: boolean;

  @Column({ type: 'boolean', default: false })
  is_new_arrival: boolean;

  @Column({ type: 'boolean', default: false })
  is_on_sale: boolean;

  @Column({ type: Date, nullable: true })
  sale_starts_at: Date;

  @Column({ type: Date, nullable: true })
  sale_ends_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  sale_badge: {
    text: string;
    color: string;
    type: 'percentage' | 'fixed' | 'badge_only';
  };

  @Column({ type: 'simple-json', nullable: true })
  images: Array<{
    url: string;
    alt?: string;
    is_primary: boolean;
    sort_order: number;
    type?: 'image' | 'video' | '3d' | 'ar';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  videos: Array<{
    url: string;
    thumbnail?: string;
    title?: string;
    duration?: number;
    provider: 'youtube' | 'vimeo' | 'self_hosted';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    name: string;
    url: string;
    type: 'datasheet' | 'manual' | 'certificate' | 'warranty' | 'brochure' | 'other';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  shipping: {
    weight_kg?: number;
    dimensions_cm?: { l: number; w: number; h: number };
    shipping_class?: string;
    free_shipping?: boolean;
    shipping_cost?: number;
    estimated_delivery_days?: number;
    ships_from?: string;
    restricted_countries?: string[];
    hazmat?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  inventory: {
    track_inventory: boolean;
    allow_backorders: boolean;
    low_stock_threshold?: number;
    warehouse_locations?: Array<{
      location_id: string;
      quantity: number;
    }>;
    sku_variants?: Array<{
      sku: string;
      attributes: Record<string, string>;
      price: number;
      quantity: number;
      images?: string[];
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  seo: {
    meta_title?: string;
    meta_description?: string;
    meta_keywords?: string[];
    canonical_url?: string;
    structured_data?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  social: {
    og_title?: string;
    og_description?: string;
    og_image?: string;
    twitter_card?: string;
    twitter_title?: string;
    twitter_description?: string;
    twitter_image?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  promotions: Array<{
    id: string;
    name: string;
    type: 'discount' | 'bogo' | 'bundle' | 'free_shipping' | 'gift';
    value: number;
    starts_at: string;
    ends_at: string;
    conditions?: any;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  warranty: {
    type: 'manufacturer' | 'seller' | 'extended' | 'none';
    duration_months?: number;
    coverage?: string;
    terms_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  returns: {
    accepted: boolean;
    days?: number;
    conditions?: string;
    return_shipping_paid_by?: 'buyer' | 'seller' | 'split';
    restocking_fee_percent?: number;
  };

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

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

  @OneToMany(() => PublicProductReview, (review) => review.product)
  reviews: PublicProductReview[];
}