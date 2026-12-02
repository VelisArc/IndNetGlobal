import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CRM_CONTACT_TYPES = ['person', 'company'] as const;
export type CrmContactType = (typeof CRM_CONTACT_TYPES)[number];

export const CRM_CONTACT_SOURCES = [
  'manual',
  'inquiry',
  'rfx',
  'referral',
  'import',
] as const;
export type CrmContactSource = (typeof CRM_CONTACT_SOURCES)[number];

export const CRM_LIFECYCLES = [
  'lead',
  'contacted',
  'qualified',
  'opportunity',
  'customer',
  'churned',
  'lost',
] as const;
export type CrmLifecycle = (typeof CRM_LIFECYCLES)[number];

/**
 * A CRM contact is either a person or a company record. Contacts are the
 * anchor of the sales pipeline: deals are always attached to exactly one
 * contact, and activities may hang off a contact, a deal, or neither's
 * counterpart;
 */
@Entity('crm_contacts')
@Check('CHK_crm_contacts_type', "contact_type IN ('person','company')")
@Check(
  'CHK_crm_contacts_source',
  "source IN ('manual','inquiry','rfx','referral','import')",
)
@Check(
  'CHK_crm_contacts_lifecycle',
  "lifecycle IN ('lead','contacted','qualified','opportunity','customer','churned','lost')",
)
@Index('IDX_crm_contacts_org_created', ['organization_id', 'created_at'])
@Index('IDX_crm_contacts_org_lifecycle', ['organization_id', 'lifecycle'])
@Index('IDX_crm_contacts_org_owner', ['organization_id', 'owner_user_id'])
export class CrmContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'varchar', length: 20, default: 'person' })
  contact_type: CrmContactType;

  @Column({ length: 240 })
  name: string;

  @Column({ length: 240, default: '' })
  company_name: string;

  @Column({ length: 160, default: '' })
  designation: string;

  @Column({ length: 200, nullable: true })
  email: string | null;

  @Column({ length: 40, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  source: CrmContactSource;

  @Column({ type: 'varchar', length: 24, default: 'lead' })
  lifecycle: CrmLifecycle;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  /** Workspace member who owns the relationship; null means unassigned. */
  @Column('uuid', { nullable: true })
  owner_user_id: string | null;

  /** Counterparty organization when the contact came from the marketplace. */
  @Column('uuid', { nullable: true })
  linked_organization_id: string | null;

  /** Set when the contact was captured from a marketplace inquiry. */
  @Column('uuid', { nullable: true })
  source_inquiry_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: Date, nullable: true })
  next_follow_up_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
