import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum BoundaryType {
  POLYGON = 'polygon',
  MULTIPOLYGON = 'multipolygon',
  POINT = 'point',
  LINESTRING = 'linestring',
  CIRCLE = 'circle',
}

export enum BoundarySource {
  GOVERNMENT = 'government',
  OPENSTREETMAP = 'openstreetmap',
  SURVEY = 'survey',
  CUSTOM = 'custom',
  IMPORTED = 'imported',
}

@Entity('geo_boundaries')
@Index(['area_hierarchy_id', 'boundary_type'])
@Index(['source', 'boundary_type'])
@Index(['geometry_type'])
export class GeoBoundaryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  area_hierarchy_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({
    type: 'enum',
    enum: BoundaryType,
  })
  boundary_type: BoundaryType;

  @Column({ type: 'text' })
  geometry: string; // GeoJSON or WKT

  @Column({ type: 'varchar', length: 50, nullable: true })
  geometry_type: string; // Feature, FeatureCollection, Geometry

  @Column({
    type: 'enum',
    enum: BoundarySource,
    default: BoundarySource.CUSTOM,
  })
  source: BoundarySource;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_id: string;

  @Column({ type: 'jsonb', default: {} })
  properties: Record<string, any>;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  centroid_lat: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  centroid_lng: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  area_sqm: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  perimeter_m: number;

  @Column({ type: 'jsonb', default: {} })
  bbox: Record<string, any>; // [minLng, minLat, maxLng, maxLat]

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_valid: boolean;

  @Column({ type: 'jsonb', default: [] })
  validation_errors: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
