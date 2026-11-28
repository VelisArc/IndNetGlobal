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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Category } from '../../catalog/entities/category.entity';

export enum LandListingType {
  SALE = 'sale',
  LEASE = 'lease',
  DEVELOPMENT = 'development',
  AGRICULTURAL = 'agricultural',
  INDUSTRIAL = 'industrial',
  COMMERCIAL = 'commercial',
  RESIDENTIAL = 'residential',
  MIXED_USE = 'mixed_use',
}

export enum LandListingStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  UNDER_OFFER = 'under_offer',
  SOLD = 'sold',
  LEASED = 'leased',
  WITHDRAWN = 'withdrawn',
  EXPIRED = 'expired',
}

export enum LandZoneType {
  RESIDENTIAL = 'residential',
  COMMERCIAL = 'commercial',
  INDUSTRIAL = 'industrial',
  AGRICULTURAL = 'agricultural',
  MIXED = 'mixed',
  SPECIAL_ECONOMIC_ZONE = 'special_economic_zone',
  EXPORT_PROCESSING_ZONE = 'export_processing_zone',
  OTHER = 'other',
}

@Entity('geo_land_listings')
@Index(['organization_id', 'status'])
@Index(['listing_type', 'status'])
@Index(['zone_type', 'status'])
@Index(['status', 'price', 'area_sqm'])
@Index(['location_lat', 'location_lng'])
export class LandListingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  created_by: string;

  @Column({
    type: 'enum',
    enum: LandListingType,
  })
  listing_type: LandListingType;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  category_id: string;

  // Location
  @Column({ type: 'decimal', precision: 10, scale: 8 })
  location_lat: number;

  @Column({ type: 'decimal', precision: 11, scale: 8 })
  location_lng: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address_line1: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address_line2: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  postal_code: string;

  @Column({ type: 'varchar', length: 100, default: 'India' })
  country: string;

  // Area details
  @Column({ type: 'decimal', precision: 15, scale: 2 })
  area_sqm: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  built_up_area_sqm: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  far: number; // Floor Area Ratio

  // Zoning
  @Column({
    type: 'enum',
    enum: LandZoneType,
    default: LandZoneType.OTHER,
  })
  zone_type: LandZoneType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  zone_code: string;

  @Column({ type: 'jsonb', default: [] })
  permitted_uses: string[];

  @Column({ type: 'jsonb', default: [] })
  restrictions: string[];

  // Pricing
  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  price: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  price_per_sqm: number;

  @Column({ type: 'boolean', default: false })
  price_negotiable: boolean;

  @Column({ type: 'jsonb', default: {} })
  pricing_terms: Record<string, any>;

  // Lease specific
  @Column({ type: 'decimal', precision: 20, scale: 2, nullable: true })
  lease_rate_per_sqm_month: number;

  @Column({ type: 'int', nullable: true })
  lease_term_months: number;

  @Column({ type: 'jsonb', default: {} })
  lease_terms: Record<string, any>;

  // Infrastructure
  @Column({ type: 'jsonb', default: {} })
  infrastructure: Record<string, any>;

  @Column({ type: 'jsonb', default: [] })
  utilities: string[];

  @Column({ type: 'jsonb', default: [] })
  nearby_facilities: string[];

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  distance_to_highway_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  distance_to_port_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  distance_to_airport_km: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  distance_to_railway_km: number;

  // Legal
  @Column({ type: 'boolean', default: false })
  clear_title: boolean;

  @Column({ type: 'boolean', default: false })
  encumbrance_free: boolean;

  @Column({ type: 'jsonb', default: [] })
  legal_documents: string[];

  @Column({ type: 'jsonb', default: [] })
  approvals: string[];

  // Media
  @Column({ type: 'jsonb', default: [] })
  images: string[];

  @Column({ type: 'jsonb', default: [] })
  documents: string[];

  @Column({ type: 'varchar', length: 500, nullable: true })
  map_embed_url: string;

  @Column({ type: 'jsonb', default: {} })
  map_bounds: Record<string, any>;

  // Status
  @Column({
    type: 'enum',
    enum: LandListingStatus,
    default: LandListingStatus.DRAFT,
  })
  status: LandListingStatus;

  @Column({ type: 'boolean', default: false })
  is_featured: boolean;

  @Column({ type: 'int', default: 0 })
  views: number;

  @Column({ type: 'int', default: 0 })
  inquiries: number;

  @Column({ type: 'timestamp', nullable: true })
  published_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @ManyToOne(() => Category)
  @JoinColumn({ name: 'category_id' })
  category: Category;
}
