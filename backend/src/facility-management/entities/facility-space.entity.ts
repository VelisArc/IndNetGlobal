import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FACILITY_SPACE_TYPE = [
  'storage',
  'office',
  'cold_room',
  'dock',
  'assembly',
  'packing',
  'parking',
  'common',
] as const;
export type FacilitySpaceType = (typeof FACILITY_SPACE_TYPE)[number];

export const FACILITY_SPACE_STATUS = ['available', 'occupied', 'reserved', 'maintenance'] as const;
export type FacilitySpaceStatus = (typeof FACILITY_SPACE_STATUS)[number];

/**
 * A space within a facility (zone, bay, cold room, dock).
 *
 * Canonical table: `facility_spaces`; `facility_id` references
 * `facility_facilities(id)`.
 */
@Entity('facility_spaces')
@Check(
  "CHK_facility_space_type",
  "space_type IN ('storage','office','cold_room','dock','assembly','packing','parking','common')",
)
@Check(
  "CHK_facility_space_status",
  "status IN ('available','occupied','reserved','maintenance')",
)
@Index('IDX_facility_space_org_facility', ['organization_id', 'facility_id'])
@Index('IDX_facility_space_org_type', ['organization_id', 'space_type'])
@Index('IDX_facility_space_org_status', ['organization_id', 'status'])
export class FacilitySpace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  facility_id: string;

  @Column({ length: 60 })
  space_code: string;

  @Column({ length: 200 })
  space_name: string;

  @Column({ type: 'varchar', length: 40 })
  space_type: FacilitySpaceType;

  @Column({ type: 'varchar', length: 20, default: 'available' })
  status: FacilitySpaceStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  area_sqm: number;

  @Column({ type: 'integer', default: 0 })
  capacity: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  min_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  max_temperature_c: number;

  @Column('jsonb', { default: '{}' })
  attributes: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
