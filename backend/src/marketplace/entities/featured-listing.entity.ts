import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum FeaturedListingType {
  HOMEPAGE_BANNER = 'homepage_banner',
  CATEGORY_TOP = 'category_top',
  SEARCH_TOP = 'search_top',
  SUPPLIER_SPOTLIGHT = 'supplier_spotlight',
  DEAL_OF_DAY = 'deal_of_day',
  NEW_ARRIVAL = 'new_arrival',
  TRENDING = 'trending',
  SPONSORED = 'sponsored',
}

export enum FeaturedListingStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  EXPIRED = 'expired',
  REJECTED = 'rejected',
}

@Entity('marketplace_featured_listings')
@Index(['listing_type', 'status'])
@Index(['product_id', 'status'])
@Index(['supplier_id', 'status'])
@Index(['status', 'starts_at', 'ends_at'])
export class FeaturedListingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({
    type: 'enum',
    enum: FeaturedListingType,
  })
  listing_type: FeaturedListingType;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @Column({ type: 'uuid', nullable: true })
  category_id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  subtitle: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  image_url: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  link_url: string;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({
    type: 'enum',
    enum: FeaturedListingStatus,
    default: FeaturedListingStatus.DRAFT,
  })
  status: FeaturedListingStatus;

  @Column({ type: 'timestamp', nullable: true })
  starts_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  ends_at: Date;

  @Column({ type: 'jsonb', default: {} })
  targeting: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  impressions: number;

  @Column({ type: 'int', default: 0 })
  clicks: number;

  @Column({ type: 'int', default: 0 })
  conversions: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;
}
