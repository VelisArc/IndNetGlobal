import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CUSTOMER_PORTAL_USER_ROLE = [
  'customer_admin',
  'customer_user',
  'customer_viewer',
] as const;
export type CustomerPortalUserRole = (typeof CUSTOMER_PORTAL_USER_ROLE)[number];

export const CUSTOMER_PORTAL_USER_STATUS = [
  'active',
  'invited',
  'suspended',
  'deactivated',
] as const;
export type CustomerPortalUserStatus = (typeof CUSTOMER_PORTAL_USER_STATUS)[number];

@Entity('customer_portal_users')
@Check(
  "CHK_customer_portal_user_role",
  "role IN ('customer_admin','customer_user','customer_viewer')",
)
@Check(
  "CHK_customer_portal_user_status",
  "status IN ('active','invited','suspended','deactivated')",
)
@Index('UQ_customer_portal_user_email', ['organization_id', 'email'], {
  unique: true,
})
@Index('IDX_customer_portal_user_org_status', ['organization_id', 'status'])
@Index('IDX_customer_portal_user_customer', ['customer_id'])
export class CustomerPortalUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  customer_id: string | null;

  @Column({ length: 200 })
  email: string;

  @Column({ length: 120 })
  full_name: string;

  @Column({ type: 'varchar', length: 40, default: 'customer_user' })
  role: CustomerPortalUserRole;

  @Column({ type: 'varchar', length: 24, default: 'invited' })
  status: CustomerPortalUserStatus;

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
