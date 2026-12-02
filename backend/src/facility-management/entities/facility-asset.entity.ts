import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ASSET_CONDITIONS = ['new', 'good', 'fair', 'poor', 'retired'] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export const ASSET_STATUSES = [
  'in_use',
  'available',
  'maintenance',
  'retired',
  'lost',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/**
 * A physical asset (equipment, furniture, IT hardware) located in a facility.
 *
 * Canonical table: `facility_assets`.
 */
@Entity('facility_assets')
@Check(
  'CHK_facility_asset_condition',
  "condition IN ('new','good','fair','poor','retired')",
)
@Check(
  'CHK_facility_asset_status',
  "status IN ('in_use','available','maintenance','retired','lost')",
)
@Index('UQ_facility_asset_tag', ['organization_id', 'facility_id', 'asset_tag'], {
  unique: true,
})
@Index('IDX_facility_assets_org_facility', ['organization_id', 'facility_id'])
@Index('IDX_facility_assets_org_status', ['organization_id', 'status'])
@Index('IDX_facility_assets_org_condition', ['organization_id', 'condition'])
export class FacilityAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId: string;

  @Column({ name: 'facility_id', type: 'uuid' })
  facilityId: string;

  @Column({ name: 'room_id', type: 'uuid', nullable: true })
  roomId?: string | null;

  @Column({ name: 'desk_id', type: 'uuid', nullable: true })
  deskId?: string | null;

  @Column({ name: 'asset_tag', length: 60 })
  assetTag: string;

  @Column({ length: 160 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ length: 100, nullable: true })
  category?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'good' })
  condition: AssetCondition;

  @Column({ type: 'varchar', length: 20, default: 'available' })
  status: AssetStatus;

  @Column({ length: 160, nullable: true })
  manufacturer?: string | null;

  @Column({ length: 160, nullable: true })
  model?: string | null;

  @Column({ name: 'serial_number', length: 160, nullable: true })
  serialNumber?: string | null;

  @Column({ name: 'purchase_date', type: Date, nullable: true })
  purchaseDate?: string | null;

  @Column({ name: 'purchase_cost', type: 'decimal', precision: 14, scale: 2, nullable: true })
  purchaseCost?: string | null;

  @Column({ name: 'warranty_expiry', type: Date, nullable: true })
  warrantyExpiry?: string | null;

  @Column({ name: 'assigned_to', length: 160, nullable: true })
  assignedTo?: string | null;

  @Column({ name: 'assigned_to_email', length: 160, nullable: true })
  assignedToEmail?: string | null;

  @Column({ name: 'assigned_at', type: 'timestamptz', nullable: true })
  assignedAt?: Date | null;

  @Column({ name: 'last_maintenance_at', type: 'timestamptz', nullable: true })
  lastMaintenanceAt?: Date | null;

  @Column({ name: 'next_maintenance_due', type: 'timestamptz', nullable: true })
  nextMaintenanceDue?: Date | null;

  @Column({ name: 'photo_url', type: 'text', nullable: true })
  photoUrl?: string | null;

  @Column({ name: 'location_notes', type: 'text', nullable: true })
  locationNotes?: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
