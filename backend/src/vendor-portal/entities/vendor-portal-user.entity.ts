import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VENDOR_PORTAL_USER_ROLE = [
  'vendor_admin',
  'vendor_user',
  'vendor_viewer',
] as const;
export type VendorPortalUserRole = (typeof VENDOR_PORTAL_USER_ROLE)[number];

export const VENDOR_PORTAL_USER_STATUS = [
  'active',
  'invited',
  'suspended',
  'deactivated',
] as const;
export type VendorPortalUserStatus = (typeof VENDOR_PORTAL_USER_STATUS)[number];

@Entity('vendor_portal_users')
@Check(
  "CHK_vendor_portal_user_role",
  "role IN ('vendor_admin','vendor_user','vendor_viewer')",
)
@Check(
  "CHK_vendor_portal_user_status",
  "status IN ('active','invited','suspended','deactivated')",
)
@Index('UQ_vendor_portal_user_email', ['organization_id', 'email'], {
  unique: true,
})
@Index('IDX_vendor_portal_user_org_status', ['organization_id', 'status'])
@Index('IDX_vendor_portal_user_supplier', ['supplier_id'])
export class VendorPortalUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 200 })
  email: string;

  @Column({ length: 120 })
  full_name: string;

  @Column({ type: 'varchar', length: 40, default: 'vendor_user' })
  role: VendorPortalUserRole;

  @Column({ type: 'varchar', length: 24, default: 'invited' })
  status: VendorPortalUserStatus;

  @Column({ type: 'text', default: '' })
  invitation_token: string;

  @Column({ nullable: true })
  invitation_expires_at: Date | null;

  @Column({ default: 0 })
  login_count: number;

  @Column({ nullable: true })
  last_login_at: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  permissions: string[];

  @Column({ type: 'text', default: '' })
  created_by: string;

  @Column({ nullable: true })
  deactivated_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
