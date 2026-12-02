import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { GeoListing } from './geo-listing.entity';

export enum GeoAttributeType {
  TEXT = 'text',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  DATE = 'date',
  SELECT = 'select',
  MULTI_SELECT = 'multi_select',
  JSON = 'json',
}

@Entity('geo_listing_attributes')
@Index(['listing_id', 'attribute_key'])
@Unique(['listing_id', 'attribute_key'])
export class GeoListingAttribute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  listing_id: string;

  @ManyToOne(() => GeoListing, (listing) => listing.attributes, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'listing_id' })
  listing: GeoListing;

  @Column({ type: 'varchar', length: 100 })
  attribute_key: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  attribute_label: string;

  @Column({ type: 'simple-enum', enum: GeoAttributeType, default: GeoAttributeType.TEXT })
  attribute_type: GeoAttributeType;

  @Column({ type: 'text', nullable: true })
  value_text: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  value_number: number;

  @Column({ type: 'boolean', nullable: true })
  value_boolean: boolean;

  @Column({ type: Date, nullable: true })
  value_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  value_json: any;

  @Column({ type: 'simple-json', nullable: true })
  options: string[];

  @Column({ type: 'boolean', default: true })
  is_searchable: boolean;

  @Column({ type: 'boolean', default: false })
  is_required: boolean;

  @Column({ type: 'int', default: 0 })
  display_order: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit: string;

  @Column({ type: 'text', nullable: true })
  help_text: string;

  @CreateDateColumn()
  created_at: Date;
}