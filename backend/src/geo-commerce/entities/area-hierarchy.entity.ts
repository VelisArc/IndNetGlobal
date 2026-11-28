import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Tree,
  TreeChildren,
  TreeParent,
} from 'typeorm';

export enum AreaType {
  COUNTRY = 'country',
  STATE = 'state',
  DISTRICT = 'district',
  TALUK = 'taluk',
  VILLAGE = 'village',
  CITY = 'city',
  TOWN = 'town',
  METRO = 'metro',
  REGION = 'region',
  ZONE = 'zone',
  SECTOR = 'sector',
  BLOCK = 'block',
  PANCHAYAT = 'panchayat',
  CUSTOM = 'custom',
}

@Entity('geo_area_hierarchy')
@Tree('closure-table')
@Index(['area_type', 'parent_id'])
@Index(['code', 'parent_id'], { unique: true })
@Index(['name', 'parent_id'])
export class AreaHierarchyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  name_local: string;

  @Column({
    type: 'enum',
    enum: AreaType,
  })
  area_type: AreaType;

  @Column({ type: 'uuid', nullable: true })
  parent_id: string;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  state_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  taluk_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  village_code: string;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  centroid_lat: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  centroid_lng: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  area_sqm: number;

  @Column({ type: 'int', nullable: true })
  population: number;

  @Column({ type: 'jsonb', default: {} })
  boundaries: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @TreeChildren()
  children: AreaHierarchyEntity[];

  @TreeParent()
  parent: AreaHierarchyEntity;
}
