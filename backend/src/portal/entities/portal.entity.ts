import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PORTAL_PERMISSIONS = [
  'view_purchase_orders',
  'acknowledge_purchase_orders',
  'submit_asn',
  'submit_invoice_reference',
  'messages',
] as const;

export type PortalPermission = (typeof PORTAL_PERMISSIONS)[number];

export const INVITE_STATUSES = ['active', 'revoked'] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export const ASN_STATUSES = ['submitted', 'confirmed', 'cancelled'] as const;
export type AsnStatus = (typeof ASN_STATUSES)[number];

export const PORTAL_INVOICE_STATUSES = ['submitted', 'accepted', 'rejected'] as const;
export type PortalInvoiceStatus = (typeof PORTAL_INVOICE_STATUSES)[number];

export interface PortalAsnLine {
  sku: string;
  item_name: string;
  quantity: number;
  po_line_reference?: string;
}

@Entity('portal_invites')
@Check('CHK_portal_invite_status', "status IN ('active','revoked')")
@Index('UQ_portal_invite_token', ['token'], { unique: true })
@Index('IDX_portal_invites_org', ['organization_id', 'status', 'created_at'])
export class PortalInvite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  token: string;

  @Column({ length: 200 })
  supplier_name: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string | null;

  @Column({ length: 180, default: '' })
  contact_email: string;

  @Column({ length: 200, default: '' })
  label: string;

  @Column({ type: 'simple-json', default: '["view_purchase_orders","acknowledge_purchase_orders","messages"]' })
  permissions: PortalPermission[];

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: InviteStatus;

  @Column({ nullable: true })
  expires_at: Date | null;

  /** Round-trip count of token redemptions; the raw token is shown once. */
  @Column({ default: 0 })
  access_count: number;

  @Column({ nullable: true })
  last_accessed_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('portal_access_logs')
@Index('IDX_portal_logs_invite', ['organization_id', 'invite_id', 'created_at'])
export class PortalAccessLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  invite_id: string;

  @Column({ length: 80 })
  action: string;

  @Column({ length: 40, default: '' })
  resource_type: string;

  @Column({ length: 80, default: '' })
  resource_id: string;

  @Column({ length: 180, default: '' })
  actor_label: string;

  @Column({ length: 80, default: '' })
  ip_address: string;

  @Column({ length: 300, default: '' })
  user_agent: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('portal_asns')
@Check('CHK_portal_asn_status', "status IN ('submitted','confirmed','cancelled')")
@Index('IDX_portal_asns_org', ['organization_id', 'invite_id', 'created_at'])
export class PortalAsn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  invite_id: string;

  @Column({ length: 200 })
  supplier_name: string;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  @Column({ length: 100, default: '' })
  po_number: string;

  @Column({ length: 200, default: '' })
  carrier_name: string;

  @Column({ length: 120, default: '' })
  tracking_number: string;

  @Column({ type: Date, nullable: true })
  expected_dispatch_date: Date | null;

  @Column({ type: Date, nullable: true })
  expected_delivery_date: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: PortalAsnLine[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 16, default: 'submitted' })
  status: AsnStatus;

  @Column({ length: 180, default: '' })
  submitted_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('portal_invoice_submissions')
@Check(
  'CHK_portal_invoice_submission_status',
  "status IN ('submitted','accepted','rejected')",
)
@Index('IDX_portal_inv_subs_org', ['organization_id', 'invite_id', 'created_at'])
export class PortalInvoiceSubmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  invite_id: string;

  @Column({ length: 200 })
  supplier_name: string;

  @Column({ length: 120 })
  invoice_number: string;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  @Column({ length: 100, default: '' })
  po_number: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  invoice_date: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 16, default: 'submitted' })
  status: PortalInvoiceStatus;

  @Column({ type: 'text', default: '' })
  review_notes: string;

  @Column({ length: 180, default: '' })
  submitted_by: string;

  @Column({ nullable: true })
  reviewed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('portal_messages')
@Index('IDX_portal_messages_org', ['organization_id', 'invite_id', 'created_at'])
export class PortalMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  invite_id: string;

  @Column({ type: 'varchar', length: 16 })
  direction: 'supplier' | 'buyer';

  @Column({ length: 300 })
  subject: string;

  @Column({ type: 'text', default: '' })
  body: string;

  @Column({ default: false })
  read_by_buyer: boolean;

  @Column({ default: false })
  read_by_supplier: boolean;

  @Column({ length: 180, default: '' })
  author: string;

  @CreateDateColumn()
  created_at: Date;
}
