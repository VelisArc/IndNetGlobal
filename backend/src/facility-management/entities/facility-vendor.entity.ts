import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FACILITY_VENDOR_STATUS = ['active', 'inactive', 'suspended', 'blacklisted'] as const;
export type FacilityVendorStatus = (typeof FACILITY_VENDOR_STATUS)[number];

export const FACILITY_VENDOR_TYPE = [
  'maintenance',
  'cleaning',
  'security',
  'hvac',
  'elevator',
  'fire_safety',
  'pest_control',
  'other',
] as const;
export type FacilityVendorType = (typeof FACILITY_VENDOR_TYPE)[number];

/** An external service vendor engaged for facility operations. */
@Entity('facility_vendors')
@Check(
  "CHK_facility_vendor_status",
  "status IN ('active','inactive','suspended','blacklisted')",
)
@Check(
  "CHK_facility_vendor_type",
  "vendor_type IN ('maintenance','cleaning','security','hvac','elevator','fire_safety','pest_control','other')",
)
@Index('UQ_facility_vendor_code', ['organization_id', 'vendor_code'], { unique: true })
@Index('IDX_facility_vendor_org_type', ['organization_id', 'vendor_type'])
@Index('IDX_facility_vendor_org_status', ['organization_id', 'status'])
export class FacilityVendor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  vendor_code: string;

  @Column({ length: 200 })
  vendor_name: string;

  @Column({ type: 'varchar', length: 40 })
  vendor_type: FacilityVendorType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: FacilityVendorStatus;

  @Column({ length: 120, nullable: true })
  contact_name: string | null;

  @Column({ length: 120, nullable: true })
  contact_email: string | null;

  @Column({ length: 120, nullable: true })
  contact_phone: string | null;

  @Column({ type: 'text', default: '' })
  address: string;

  @Column({ type: 'text', default: '' })
  scope_of_work: string;

  @Column({ type: 'text', default: '' })
  slas: string;

  @Column({ type: Date, nullable: true })
  contract_start: Date | null;

  @Column({ type: Date, nullable: true })
  contract_end: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
