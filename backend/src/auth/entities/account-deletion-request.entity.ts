import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type AccountDeletionPurpose = 'deletion' | 'reactivation';

export type AccountDeletionRequestStatus =
  | 'otp_sent'
  | 'confirmed_deactivated'
  | 'deletion_applied'
  | 'cancelled_by_reactivation'
  | 'restored_by_support'
  | 'purged'
  | 'expired'
  | 'superseded';

@Entity('auth_account_deletion_requests')
@Index('idx_acct_del_user_created', ['user_id', 'created_at'])
@Index('idx_acct_del_status_sched', ['status', 'scheduled_deletion_at'])
@Index('idx_acct_del_status_purge', ['status', 'permanent_purge_at'])
export class AccountDeletionRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ length: 64 })
  user_id: string;

  @Column({ nullable: true, length: 64 })
  organization_id: string | null;

  @Index()
  @Column({ length: 255 })
  email: string;

  @Column({ length: 24, default: 'deletion' })
  purpose: AccountDeletionPurpose;

  @Column({ length: 40, default: 'otp_sent' })
  status: AccountDeletionRequestStatus;

  @Column({ nullable: true, length: 128 })
  otp_hash: string | null;

  @Column({ default: 0 })
  otp_attempts: number;

  @Column({ nullable: true })
  otp_expires_at: Date | null;

  @Column({ nullable: true })
  otp_verified_at: Date | null;

  @Column({ nullable: true, length: 255 })
  reason: string | null;

  @Column({ nullable: true, type: 'text' })
  feedback: string | null;

  @Column({ nullable: true, length: 40 })
  org_status_before_deletion: string | null;

  @Column({ default: false })
  org_deactivated_with_user: boolean;

  @Column({ nullable: true, length: 64 })
  requested_ip: string | null;

  @Column({ nullable: true, type: 'text' })
  requested_user_agent: string | null;

  @Column({ nullable: true })
  scheduled_deletion_at: Date | null;

  @Column({ nullable: true })
  deletion_applied_at: Date | null;

  @Column({ nullable: true })
  permanent_purge_at: Date | null;

  @Column({ nullable: true })
  restored_at: Date | null;

  @Column({ nullable: true })
  grace_reminder_sent_at: Date | null;

  @Column({ nullable: true })
  purge_reminder_sent_at: Date | null;

  @Column({ nullable: true, length: 64 })
  restored_by_user_id: string | null;

  @Column({ nullable: true, type: 'text' })
  support_note: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
