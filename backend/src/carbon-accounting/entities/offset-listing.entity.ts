import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const OFFSET_LISTING_STATUS = [
  'draft',
  'active',
  'sold',
  'expired',
  'withdrawn',
] as const;
export type OffsetListingStatus = (typeof OFFSET_LISTING_STATUS)[number];

export const OFFSET_LISTING_TYPE = [
  'carbon_credit',
  'renewable_energy_certificate',
  'custom',
] as const;
export type OffsetListingType = (typeof OFFSET_LISTING_TYPE)[number];

export interface OffsetListingPricing {
  price_per_unit: number;
  currency: string;
  minimum_quantity: number;
  discount_tiers?: Array<{
    min_quantity: number;
    discount_percent: number;
  }>;
}

export interface OffsetListingLocation {
  country: string;
  state?: string | null;
  city?: string | null;
}

@Entity('offset_listings')
@Check(
  'CHK_offset_listings_status',
  "status IN ('draft','active','sold','expired','withdrawn')",
)
@Check(
  'CHK_offset_listings_type',
  "type IN ('carbon_credit','renewable_energy_certificate','custom')",
)
@Index('IDX_offset_listings_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_offset_listings_org_type', ['organization_id', 'type', 'status'])
@Index('IDX_offset_listings_status_price', ['status', 'price_per_unit'])
export class OffsetListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: OffsetListingType;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: OffsetListingStatus;

  @Column({ length: 40, nullable: true })
  credit_type: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  project: Record<string, unknown>;

  @Column({ default: 0 })
  total_quantity: number;

  @Column({ default: 0 })
  available_quantity: number;

  @Column({ default: 0 })
  sold_quantity: number;

  @Column({ type: 'simple-json', default: '{}' })
  pricing: OffsetListingPricing;

  @Column({ type: 'simple-json', default: '{}' })
  location: OffsetListingLocation;

  @Column({ type: Date, nullable: true })
  vintage_year: number | null;

  @Column({ type: Date, nullable: true })
  expiry_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  certifications: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  documentation_url: string;

  @Column({ nullable: true })
  published_at: Date | null;

  @Column({ default: 0 })
  view_count: number;

  @Column({ default: 0 })
  inquiry_count: number;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
