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
  Tree,
  TreeChildren,
  TreeParent,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum GeoZoneLevel {
  COUNTRY = 'country',
  STATE = 'state',
  DISTRICT = 'district',
  TALUK = 'taluk',
  CITY = 'city',
  ZONE = 'zone',
  WARD = 'ward',
  VILLAGE = 'village',
  LOCALITY = 'locality',
  STREET = 'street',
}

@Entity('geo_zones')
@Tree('materialized-path')
@Index(['organization_id', 'level'])
@Index(['parent_id', 'level'])
@Index(['code'])
@Index(['level', 'is_active'])
export class GeoZone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_id: string;

  @TreeParent()
  @ManyToOne(() => GeoZone, (zone) => zone.children, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parent_id' })
  parent: GeoZone;

  @TreeChildren()
  @OneToMany(() => GeoZone, (zone) => zone.parent)
  children: GeoZone[];

  @Column({ type: 'simple-enum', enum: GeoZoneLevel })
  @Index()
  level: GeoZoneLevel;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  name_local: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  longitude: number;

  @Column({ type: 'simple-json', nullable: true })
  boundary: any;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  area_sqkm: number;

  @Column({ type: 'int', nullable: true })
  population: number;

  @Column({ type: 'simple-json', nullable: true })
  demographics: {
    male_percent?: number;
    female_percent?: number;
    literacy_rate?: number;
    avg_income?: number;
    employment_rate?: number;
    industry_breakdown?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  infrastructure: {
    road_density_km_sqkm?: number;
    railway_stations?: number;
    airports?: number;
    ports?: number;
    metro_lines?: number;
    bus_depots?: number;
    power_substations?: number;
    water_treatment_plants?: number;
    sewerage_coverage_percent?: number;
    internet_penetration_percent?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  industrial_profile: {
    industrial_estates?: number;
    sez_count?: number;
    major_industries?: string[];
    export_oriented_units?: number;
    msme_count?: number;
    logistics_parks?: number;
    warehousing_sqft?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  commercial_profile: {
    shopping_malls?: number;
    office_spaces_sqft?: number;
    retail_outlets?: number;
    hotels?: number;
    restaurants?: number;
    coworking_spaces?: number;
    data_centers?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  real_estate_trends: {
    avg_price_per_sqft_residential?: number;
    avg_price_per_sqft_commercial?: number;
    avg_price_per_sqft_industrial?: number;
    avg_rent_per_sqft_residential?: number;
    avg_rent_per_sqft_commercial?: number;
    avg_rent_per_sqft_industrial?: number;
    price_trend_1y_percent?: number;
    price_trend_5y_percent?: number;
    rental_yield_residential?: number;
    rental_yield_commercial?: number;
    vacancy_rate_residential?: number;
    vacancy_rate_commercial?: number;
    absorption_rate_sqft_per_year?: number;
    new_supply_sqft_per_year?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  regulatory: {
    far_residential?: number;
    far_commercial?: number;
    far_industrial?: number;
    max_height_residential_m?: number;
    max_height_commercial_m?: number;
    max_height_industrial_m?: number;
    parking_requirements?: Record<string, string>;
    green_building_mandatory?: boolean;
    rainwater_harvesting_mandatory?: boolean;
    solar_mandatory_above_kw?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  incentives: {
    stamp_duty_concession?: boolean;
    stamp_duty_percent?: number;
    registration_fee_concession?: boolean;
    property_tax_holiday_years?: number;
    electricity_duty_exemption?: boolean;
    capital_subsidy_percent?: number;
    interest_subsidy_percent?: number;
    export_incentives?: string[];
    special_incentives?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  connectivity_scores: {
    highway_connectivity?: number;
    rail_connectivity?: number;
    air_connectivity?: number;
    port_connectivity?: number;
    metro_connectivity?: number;
    digital_connectivity?: number;
    overall_score?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  livability_scores: {
    safety_score?: number;
    healthcare_score?: number;
    education_score?: number;
    recreation_score?: number;
    environment_score?: number;
    cost_of_living_index?: number;
    overall_score?: number;
  };

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_featured: boolean;

  @Column({ type: 'int', default: 0 })
  display_order: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  banner_image_url: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  map_tile_url: string;

  @Column({ type: 'simple-json', nullable: true })
  custom_fields: Record<string, any>;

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
}