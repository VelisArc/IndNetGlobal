import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type VisitorType = 'guest' | 'vendor' | 'candidate' | 'contractor' | 'partner' | 'other';
export type VisitStatus = 'scheduled' | 'checked_in' | 'in_meeting' | 'checked_out' | 'cancelled';
export type IdType =
  | 'passport'
  | 'driving_license'
  | 'national_id'
  | 'employee_id'
  | 'business_card'
  | 'none';

export const VISITOR_TYPES: VisitorType[] = [
  'guest',
  'vendor',
  'candidate',
  'contractor',
  'partner',
  'other',
];

export const VISIT_STATUSES: VisitStatus[] = [
  'scheduled',
  'checked_in',
  'in_meeting',
  'checked_out',
  'cancelled',
];

export const ID_TYPES: IdType[] = [
  'passport',
  'driving_license',
  'national_id',
  'employee_id',
  'business_card',
  'none',
];

/** A registered visitor to a facility with check-in/check-out lifecycle. */
@Entity('facility_visitors')
@Check(
  'CHK_visitor_type',
  "type IN ('guest','vendor','candidate','contractor','partner','other')",
)
@Check(
  'CHK_visit_status',
  "status IN ('scheduled','checked_in','in_meeting','checked_out','cancelled')",
)
@Check(
  'CHK_id_type',
  "id_type IN ('passport','driving_license','national_id','employee_id','business_card','none')",
)
@Index('IDX_facility_visitors_org_facility', ['organizationId', 'facilityId'])
@Index('IDX_facility_visitors_org_status', ['organizationId', 'status'])
@Index('IDX_facility_visitors_org_email', ['organizationId', 'email'])
@Index('IDX_facility_visitors_checkin', ['organizationId', 'checkedInAt'])
export class Visitor {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'facility_id', type: 'uuid' })
  facilityId!: string;

  @Column({ length: 40 })
  visitorCode!: string;

  @Column({ length: 160 })
  fullName!: string;

  @Column({ length: 160 })
  email!: string;

  @Column({ name: 'phone', length: 40, nullable: true })
  phone?: string | null;

  @Column({ name: 'visitor_type', type: 'varchar', length: 20, default: 'guest' })
  type!: VisitorType;

  @Column({ name: 'company', length: 160, nullable: true })
  company?: string | null;

  @Column({ name: 'purpose', type: 'text', nullable: true })
  purpose?: string | null;

  @Column({ name: 'host_name', length: 160, nullable: true })
  hostName?: string | null;

  @Column({ name: 'host_email', length: 160, nullable: true })
  hostEmail?: string | null;

  @Column({ name: 'host_phone', length: 40, nullable: true })
  hostPhone?: string | null;

  @Column({ name: 'id_type', type: 'varchar', length: 20, default: 'none' })
  idType!: IdType;

  @Column({ name: 'id_number', length: 80, nullable: true })
  idNumber?: string | null;

  @Column({ name: 'photo_url', type: 'text', nullable: true })
  photoUrl?: string | null;

  @Column({ name: 'scheduled_at', type: Date, nullable: true })
  scheduledAt?: Date | null;

  @Column({ name: 'expected_duration_minutes', type: 'int', nullable: true })
  expectedDurationMinutes?: number | null;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'scheduled' })
  status!: VisitStatus;

  @Column({ name: 'checked_in_at', type: Date, nullable: true })
  checkedInAt?: Date | null;

  @Column({ name: 'checked_out_at', type: Date, nullable: true })
  checkedOutAt?: Date | null;

  @Column({ name: 'check_in_by', length: 160, nullable: true })
  checkInBy?: string | null;

  @Column({ name: 'badge_issued', type: 'boolean', default: false })
  badgeIssued!: boolean;

  @Column({ name: 'badge_number', length: 40, nullable: true })
  badgeNumber?: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
