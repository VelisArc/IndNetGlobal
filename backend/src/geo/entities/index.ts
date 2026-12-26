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

@Entity('geo_entities')
@Index(['parent_id'])
@Index(['type'])
export class GeoEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 20 })
  type: string; // country, state, district, city, area, pincode, parcel

  @Column({ length: 200 })
  name: string;

  @Column({ nullable: true })
  parent_id: string;

  @Column({ nullable: true, length: 20 })
  code: string;

  @Column({ type: 'simple-json', nullable: true })
  boundary_geojson: any;

  @Column({ type: 'float', nullable: true })
  center_lat: number;

  @Column({ type: 'float', nullable: true })
  center_lng: number;

  @Column({ default: true })
  is_active: boolean;

  @OneToMany(() => GeoEntity, (entity) => entity.parent)
  children: GeoEntity[];

  @ManyToOne(() => GeoEntity)
  @JoinColumn({ name: 'parent_id' })
  parent: GeoEntity;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('geo_listings')
@Index(['organization_id'])
@Index(['status'])
export class GeoListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => GeoEntity)
  @JoinColumn({ name: 'geo_entity_id' })
  @Index()
  geo_entity: GeoEntity;

  @Column()
  geo_entity_id: string;

  @Column({ nullable: true })
  organization_id: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, default: 'land' })
  listing_type: string; // land, building, warehouse, factory, farm

  @Column({ length: 50, default: 'sale' })
  purpose: string; // sale, lease, rent, lease_to_own

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  price: number;

  @Column({ nullable: true, length: 20 })
  currency: string;

  @Column('decimal', { precision: 12, scale: 6, nullable: true })
  area_sqft: number;

  @Column({ nullable: true, length: 20 })
  area_unit: string;

  @Column({ nullable: true, length: 100 })
  zoning_type: string; // agricultural, residential, commercial, industrial, mixed_use, sez

  @Column({ default: 'draft', length: 50 })
  status: string;

  @Column({ nullable: true, type: 'simple-json' })
  images: string[];

  @Column({ nullable: true, length: 50 })
  listed_by_name: string;

  @Column({ nullable: true, length: 255 })
  listed_by_email: string;

  @Column({ nullable: true, length: 30 })
  listed_by_phone: string;

  @Column({ default: false })
  is_verified: boolean;

  @Column({ default: 0 })
  lead_count: number;

  @Column({ type: 'simple-json', nullable: true })
  amenities: string[];

  @Column({ type: 'text', nullable: true })
  additional_details: string;

  @Column({ length: 50, nullable: true })
  verification_status: string;

  @Column({ nullable: true })
  verified_at: Date;

  @Column({ nullable: true })
  verified_by: string;

  @Column({ type: 'text', nullable: true })
  verification_notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('geo_leads')
@Index(['geo_listing_id'])
@Index('IDX_geo_leads_follow_up', ['status', 'follow_up_at'])
@Index('UQ_geo_lead_request', ['geo_listing_id', 'client_request_id'], { unique: true })
export class GeoLead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  geo_listing_id: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  client_request_id: string;

  @Column()
  name: string;

  @Column()
  email: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ type: 'text', nullable: true })
  message: string;

  @Column({ length: 100 })
  source: string;

  @Column({ default: 'new', length: 50 })
  status: string;

  @Column({ nullable: true })
  follow_up_at: Date;

  @Column({ default: 1 })
  workflow_version: number;

  @Column({ default: 0 })
  score: number;

  @Column({ length: 50, nullable: true })
  qualification_status: string;

  @Column({ type: 'text', nullable: true })
  qualification_notes: string;

  @Column({ nullable: true })
  qualified_at: Date;

  @Column({ nullable: true })
  qualified_by: string;

  @Column({ nullable: true })
  assigned_to: string;

  @Column({ nullable: true })
  assigned_at: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('geo_lead_events')
@Index('IDX_geo_lead_events_history', ['lead_id', 'created_at'])
export class GeoLeadEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') lead_id: string;
  @Column('uuid') actor_id: string;
  @Column({ length: 30 }) kind: string;
  @Column({ type: 'text', nullable: true }) note: string;
  @Column({ type: 'simple-json' }) changes: Record<string, unknown>;
  @CreateDateColumn() created_at: Date;
}

@Entity('geo_saved_searches')
@Index('IDX_geo_saved_searches_user_created', ['user_id', 'created_at'])
@Index('IDX_geo_search_alert_due', ['alert_enabled', 'last_checked_at'])
@Index('IDX_geo_alert_attempt', ['alert_enabled', 'last_attempt_at', 'last_checked_at'])
export class GeoSavedSearch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  user_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'simple-json' })
  filters: Record<string, any>;

  @Column({ default: false })
  alert_enabled: boolean;

  @Column({ type: Date, nullable: true })
  last_checked_at: Date | null;

  @Column({ type: Date, nullable: true })
  last_attempt_at: Date | null;

  @Column({ default: 0 })
  consecutive_failures: number;

  @CreateDateColumn()
  created_at: Date;
}


export type GeoRoutePoint = { lat: number; lng: number };
export type GeoRouteStop = GeoRoutePoint & { listing_id: string; title: string; location_name: string };
export type GeoRouteSnapshot = {
  origin: GeoRoutePoint; return_to_origin: boolean; stops: GeoRouteStop[];
  distance_km: number; original_distance_km: number; method: 'haversine_2opt_v1';
};

@Entity('geo_route_plans')
@Index('IDX_geo_route_plans_org_updated', ['organization_id', 'updated_at'])
@Index('UQ_geo_route_plans_request', ['organization_id', 'client_request_id'], { unique: true })
export class GeoRoutePlan {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column({ length: 36 }) client_request_id: string;
  @Column({ length: 64, select: false }) request_hash: string;
  @Column({ length: 160 }) name: string;
  @Column({ length: 20, default: 'active' }) status: string;
  @Column({ type: 'simple-json' }) snapshot: GeoRouteSnapshot;
  @Column({ default: 1 }) version: number;
  @Column() created_by: string;
  @Column() updated_by: string;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('geo_route_plan_events')
@Index('IDX_geo_route_plan_events_history', ['plan_id', 'created_at'])
@Index('UQ_geo_route_plan_events_version', ['plan_id', 'plan_version'], { unique: true })
export class GeoRoutePlanEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') plan_id: string;
  @Column() actor_id: string;
  @Column({ length: 20 }) kind: string;
  @Column() plan_version: number;
  @CreateDateColumn() created_at: Date;
}
