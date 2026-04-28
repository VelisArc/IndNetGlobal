import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('geo_listings')
export class GeoListing {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  listing_type: string; // land, commercial, industrial, warehouse, plot

  @Column()
  country: string;

  @Column()
  state: string;

  @Column({ nullable: true })
  district: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  pin_code: string;

  @Column({ nullable: true })
  address: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  area_sqft: number;

  @Column({ nullable: true })
  area_unit: string;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  price: number;

  @Column({ nullable: true })
  price_unit: string; // per_sqft, total, per_acre

  @Column({ nullable: true })
  usage_type: string; // agricultural, commercial, industrial, residential, mixed

  @Column({ nullable: true })
  zoning: string;

  @Column({ default: 'available' })
  availability: string; // available, under_negotiation, sold

  @Column({ nullable: true })
  owner_name: string;

  @Column({ nullable: true })
  owner_contact: string;

  @Column({ nullable: true })
  broker_name: string;

  @Column({ type: 'simple-json', nullable: true })
  images: string[];

  @Column({ type: 'simple-json', nullable: true })
  documents: string[];

  @Column('decimal', { precision: 10, scale: 7, nullable: true })
  latitude: number;

  @Column('decimal', { precision: 10, scale: 7, nullable: true })
  longitude: number;

  @Column({ type: 'simple-json', nullable: true })
  boundary_polygon: any;

  @Column({ default: false })
  is_verified: boolean;

  @Column({ nullable: true })
  listed_by: string;

  @CreateDateColumn()
  created_at: Date;
}
