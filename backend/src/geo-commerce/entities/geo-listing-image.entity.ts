import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { GeoListing } from './geo-listing.entity';

export enum GeoImageType {
  EXTERIOR = 'exterior',
  INTERIOR = 'interior',
  AERIAL = 'aerial',
  SITE_PLAN = 'site_plan',
  FLOOR_PLAN = 'floor_plan',
  MAP = 'map',
  DOCUMENT = 'document',
  VIRTUAL_TOUR = 'virtual_tour',
  DRONE = 'drone',
  NEIGHBORHOOD = 'neighborhood',
}

@Entity('geo_listing_images')
@Index(['listing_id', 'is_primary'])
@Index(['listing_id', 'display_order'])
export class GeoListingImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  listing_id: string;

  @ManyToOne(() => GeoListing, (listing) => listing.images, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: GeoListing;

  @Column({ type: 'simple-enum', enum: GeoImageType, default: GeoImageType.EXTERIOR })
  image_type: GeoImageType;

  @Column({ type: 'varchar', length: 500 })
  url: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  thumbnail_url: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  caption: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  alt_text: string;

  @Column({ type: 'int', default: 0 })
  display_order: number;

  @Column({ type: 'boolean', default: false })
  is_primary: boolean;

  @Column({ type: 'boolean', default: false })
  is_verified: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: {
    width?: number;
    height?: number;
    size_bytes?: number;
    format?: string;
    camera?: string;
    taken_at?: string;
    gps_coordinates?: { lat: number; lng: number };
  };

  @CreateDateColumn()
  created_at: Date;
}