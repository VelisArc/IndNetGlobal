import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Per-user quota for a quota period.
 *
 * A user without a quota row for a period inherits the plan default. Explicit
 * rows exist for the cases that need an override — a ramped rep, a stretch
 * target, or a part-period assignment.
 */
@Entity('commission_quotas')
@Check('CHK_commission_quota_amount', 'quota_amount >= 0')
@Index('UQ_commission_quota_user_period', ['organization_id', 'user_id', 'period'], { unique: true })
@Index('IDX_commission_quota_org_period', ['organization_id', 'period'])
export class CommissionQuota {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 32 })
  period: string;

  @Column({ length: 64 })
  user_id: string;

  @Column({ length: 200, default: '' })
  user_name: string;

  @Column({ length: 64, nullable: true })
  plan_id: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  quota_amount: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}