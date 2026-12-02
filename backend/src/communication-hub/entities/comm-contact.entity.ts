import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COMM_CONTACT_STATUSES = ['active', 'blocked', 'merged'] as const;
export type CommContactStatus = (typeof COMM_CONTACT_STATUSES)[number];

/** One customer identity, resolved across every channel handle it owns. */
@Entity('comm_contacts')
@Check(
  'CHK_comm_contact_status',
  "status IN ('active','blocked','merged')",
)
@Index('UQ_comm_contact_email', ['organization_id', 'primary_email'], {
  unique: true,
})
@Index('IDX_comm_contact_org_status', ['organization_id', 'status', 'created_at'])
export class CommContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  display_name: string;

  @Column({ length: 200, default: '' })
  primary_email: string;

  @Column({ length: 40, default: '' })
  primary_phone: string;

  @Column({ length: 120, default: '' })
  company_name: string;

  @Column({ length: 60, default: '' })
  country_code: string;

  /** Number of distinct channel handles resolved onto this contact. */
  @Column({ type: 'integer', default: 0 })
  identity_count: number;

  @Column({ type: 'integer', default: 0 })
  conversation_count: number;

  /** 0-100 relationship strength recomputed on every conversation change. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 50 })
  engagement_score: number;

  /** Contact-level suppression: no outbound messages are accepted. */
  @Column({ type: 'boolean', default: false })
  do_not_disturb: boolean;

  @Column({ type: 'integer', default: 0 })
  open_conversations: number;

  @Column({ type: 'integer', default: 0 })
  sla_breaches: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: CommContactStatus;

  /** Set when two contacts were merged: the surviving contact keeps this row. */
  @Column('uuid', { nullable: true })
  merged_into_id: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}