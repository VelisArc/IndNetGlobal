import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { GeoListingImage } from './geo-listing-image.entity';
import { GeoListingAttribute } from './geo-listing-attribute.entity';
import { GeoInquiry } from './geo-inquiry.entity';

export enum GeoListingType {
  LAND = 'land',
  COMMERCIAL = 'commercial',
  INDUSTRIAL = 'industrial',
  AGRICULTURAL = 'agricultural',
  RESIDENTIAL = 'residential',
  MIXED_USE = 'mixed_use',
  WAREHOUSE = 'warehouse',
  FACTORY = 'factory',
  OFFICE = 'office',
  RETAIL = 'retail',
  COWORKING = 'coworking',
  DATA_CENTER = 'data_center',
  COLD_STORAGE = 'cold_storage',
  LOGISTICS_PARK = 'logistics_park',
  SPECIAL_ECONOMIC_ZONE = 'special_economic_zone',
}

export enum GeoListingStatus {
  DRAFT = 'draft',
  PENDING_VERIFICATION = 'pending_verification',
  ACTIVE = 'active',
  UNDER_NEGOTIATION = 'under_negotiation',
  OFF_MARKET = 'off_market',
  SOLD = 'sold',
  LEASED = 'leased',
  EXPIRED = 'expired',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended',
}

export enum GeoTransactionType {
  SALE = 'sale',
  LEASE = 'lease',
  RENT = 'rent',
  JOINT_VENTURE = 'joint_venture',
  REVENUE_SHARE = 'revenue_share',
  BUILD_TO_SUIT = 'build_to_suit',
  SALE_LEASEBACK = 'sale_leaseback',
}

export enum GeoZoneType {
  RESIDENTIAL = 'residential',
  COMMERCIAL = 'commercial',
  INDUSTRIAL = 'industrial',
  AGRICULTURAL = 'agricultural',
  MIXED = 'mixed',
  SPECIAL_ECONOMIC = 'special_economic',
  EXPORT_PROCESSING = 'export_processing',
  SOFTWARE_TECHNOLOGY = 'software_technology',
  BIOTECHNOLOGY = 'biotechnology',
  FOOD_PROCESSING = 'food_processing',
  TEXTILE = 'textile',
  PHARMACEUTICAL = 'pharmaceutical',
  AUTOMOTIVE = 'automotive',
  CHEMICAL = 'chemical',
  LOGISTICS = 'logistics',
  DATA_CENTER = 'data_center',
  RENEWABLE_ENERGY = 'renewable_energy',
}

@Entity('geo_listings')
@Index(['organization_id', 'status'])
@Index(['listing_type', 'status'])
@Index(['zone_type', 'status'])
@Index(['state', 'city', 'status'])
@Index(['latitude', 'longitude'])
@Index(['price', 'status'])
@Index(['area_sqft', 'status'])
@Unique(['organization_id', 'reference_number'])
export class GeoListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, unique: true })
  reference_number: string;

  @Column({ type: 'simple-enum', enum: GeoListingType })
  @Index()
  listing_type: GeoListingType;

  @Column({ type: 'simple-enum', enum: GeoTransactionType })
  transaction_type: GeoTransactionType;

  @Column({ type: 'simple-enum', enum: GeoZoneType, nullable: true })
  @Index()
  zone_type: GeoZoneType;

  @Column({ type: 'simple-enum', enum: GeoListingStatus, default: GeoListingStatus.DRAFT })
  @Index()
  status: GeoListingStatus;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  plot_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  survey_number: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address_line_1: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address_line_2: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  city: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  state: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  pincode: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  taluk: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  village: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @Index()
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @Index()
  longitude: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  area_sqft: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  area_acres: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  area_hectares: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  built_up_area_sqft: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  carpet_area_sqft: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  floor_area_ratio: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  ground_coverage_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  @Index()
  price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  price_per_sqft: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  price_per_acre: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  monthly_rent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  monthly_rent_per_sqft: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  lease_term_years: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  lock_in_period_months: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  escalation_percent_per_year: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  security_deposit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  maintenance_charges_per_sqft: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  property_tax_per_year: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  ownership_type: string;

  @Column({ type: 'boolean', default: false })
  is_freehold: boolean;

  @Column({ type: 'boolean', default: false })
  is_leasehold: boolean;

  @Column({ type: 'int', nullable: true })
  leasehold_years_remaining: number;

  @Column({ type: 'boolean', default: false })
  has_clear_title: boolean;

  @Column({ type: 'boolean', default: false })
  is_mortgaged: boolean;

  @Column({ type: 'text', nullable: true })
  encumbrances: string;

  @Column({ type: 'boolean', default: false })
  has_occupancy_certificate: boolean;

  @Column({ type: 'boolean', default: false })
  has_completion_certificate: boolean;

  @Column({ type: 'boolean', default: false })
  has_fire_noc: boolean;

  @Column({ type: 'boolean', default: false })
  has_environmental_clearance: boolean;

  @Column({ type: 'boolean', default: false })
  has_building_plan_approval: boolean;

  @Column({ type: 'boolean', default: false })
  is_rera_registered: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  rera_registration_number: string;

  @Column({ type: 'boolean', default: false })
  has_power_connection: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  power_load_kva: string;

  @Column({ type: 'boolean', default: false })
  has_water_connection: boolean;

  @Column({ type: 'boolean', default: false })
  has_drainage: boolean;

  @Column({ type: 'boolean', default: false })
  has_effluent_treatment: boolean;

  @Column({ type: 'boolean', default: false })
  has_road_access: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  road_width_feet: string;

  @Column({ type: 'boolean', default: false })
  is_corner_plot: boolean;

  @Column({ type: 'int', default: 0 })
  number_of_floors: number;

  @Column({ type: 'int', nullable: true })
  floor_number: number;

  @Column({ type: 'boolean', default: false })
  has_lift: boolean;

  @Column({ type: 'boolean', default: false })
  has_parking: boolean;

  @Column({ type: 'int', default: 0 })
  parking_spaces: number;

  @Column({ type: 'boolean', default: false })
  has_security: boolean;

  @Column({ type: 'boolean', default: false })
  has_fire_safety: boolean;

  @Column({ type: 'boolean', default: false })
  has_cctv: boolean;

  @Column({ type: 'boolean', default: false })
  has_backup_power: boolean;

  @Column({ type: 'simple-json', nullable: true })
  amenities: string[];

  @Column({ type: 'simple-json', nullable: true })
  nearby_landmarks: string[];

  @Column({ type: 'simple-json', nullable: true })
  connectivity: {
    highway_km?: number;
    railway_station_km?: number;
    airport_km?: number;
    metro_km?: number;
    bus_stop_km?: number;
    port_km?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  zoning_details: {
    permissible_use?: string[];
    restricted_use?: string[];
    max_far?: number;
    max_height_meters?: number;
    setback_front_meters?: number;
    setback_rear_meters?: number;
    setback_side_meters?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  soil_report: {
    soil_type?: string;
    bearing_capacity_tonnes_sqm?: number;
    water_table_depth_meters?: number;
    seismic_zone?: string;
    flood_zone?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  environmental: {
    green_building_certified?: boolean;
    certification_type?: string;
    energy_rating?: string;
    water_harvesting?: boolean;
    solar_installed?: boolean;
    waste_management?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  financials: {
    expected_roi_percent?: number;
    payback_period_years?: number;
    cap_rate_percent?: number;
    gross_yield_percent?: number;
    net_yield_percent?: number;
    comparable_sales?: Array<{
      address: string;
      price_per_sqft: number;
      date: string;
      area_sqft: number;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    type: string;
    name: string;
    url: string;
    verified: boolean;
    verified_at?: string;
    verified_by?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  virtual_tour: {
    has_3d_tour: boolean;
    tour_url?: string;
    has_drone_video: boolean;
    drone_video_url?: string;
    floor_plans?: Array<{ name: string; url: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  seo: {
    meta_title?: string;
    meta_description?: string;
    keywords?: string[];
    canonical_url?: string;
  };

  @Column({ type: 'int', default: 0 })
  view_count: number;

  @Column({ type: 'int', default: 0 })
  inquiry_count: number;

  @Column({ type: 'int', default: 0 })
  favorite_count: number;

  @Column({ type: 'int', default: 0 })
  share_count: number;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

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

  @OneToMany(() => GeoListingImage, (image) => image.listing)
  images: GeoListingImage[];

  @OneToMany(() => GeoListingAttribute, (attr) => attr.listing)
  attributes: GeoListingAttribute[];

  @OneToMany(() => GeoInquiry, (inquiry) => inquiry.listing)
  inquiries: GeoInquiry[];
}