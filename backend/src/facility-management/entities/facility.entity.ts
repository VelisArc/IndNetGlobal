import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FACILITY_TYPES = [
  'office',
  'warehouse',
  'plant',
  'retail',
  'datacenter',
  'other',
] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];

export const FACILITY_STATUSES = [
  'active',
  'inactive',
  'maintenance',
  'closed',
] as const;
export type FacilityStatus = (typeof FACILITY_STATUSES)[number];

/**
 * A physical site / building managed by the organization.
 *
 * Canonical table: `facility_facilities` (see migration
 * `20261231000000-FacilityManagement`). It is the parent of rooms, desks,
 * visitors, spaces, work orders and assets.
 */
@Entity('facility_facilities')
@Check(
  'CHK_facility_type',
  "facility_type IN ('office','warehouse','plant','retail','datacenter','other')",
)
@Check(
  'CHK_facility_status',
  "status IN ('active','inactive','maintenance','closed')",
)
@Index('UQ_facility_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_facility_org_type', ['organization_id', 'facility_type'])
@Index('IDX_facility_org_status', ['organization_id', 'status'])
export class Facility {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 160 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'facility_type', type: 'varchar', length: 20, default: 'office' })
  type: FacilityType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: FacilityStatus;

  @Column({ name: 'street_address', type: 'text', nullable: true })
  streetAddress?: string | null;

  @Column({ length: 120, nullable: true })
  city?: string | null;

  @Column({ name: 'state_province', length: 120, nullable: true })
  stateProvince?: string | null;

  @Column({ name: 'postal_code', length: 40, nullable: true })
  postalCode?: string | null;

  @Column({ length: 80, nullable: true })
  country?: string | null;

  @Column({ length: 80, nullable: true })
  timezone?: string | null;

  @Column({ length: 40, nullable: true })
  phone?: string | null;

  @Column({ length: 160, nullable: true })
  email?: string | null;

  @Column({ name: 'site_manager', length: 160, nullable: true })
  siteManager?: string | null;

  @Column({ name: 'total_floor_area', type: 'decimal', precision: 12, scale: 2, nullable: true })
  totalFloorArea?: string | null;

  @Column({ name: 'operating_hours', type: 'text', nullable: true })
  operatingHours?: string | null;

  @Column({ name: 'is_headquarters', type: 'boolean', default: false })
  isHeadquarters: boolean;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
