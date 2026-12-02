import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const CLAWBACK_STATUSES = ['open', 'recovered', 'waived', 'written_off'] as const;
export type ClawbackStatus = (typeof CLAWBACK_STATUSES)[number];

/**
 * A claw-back: commission earned on business that later reversed.
 *
 * The reason is mandatory so finance can always explain a negative adjustment,
 * and the originating statement is referenced for auditability.
 */
@Entity('commission_clawbacks')
@Check('CHK_commission_clawback_status', "status IN ('open','recovered','waived','written_off')")
@Check('CHK_commission_clawback_amount', 'amount > 0')
@Index('IDX_commission_clawback_org_user', ['organization_id', 'user_id', 'period'])
export class CommissionClawback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 64 })
  statement_id: string | null;

  @Column({ length: 64 })
  user_id: string;

  @Column({ length: 32 })
  period: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 200 })
  reason: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: ClawbackStatus;

  @Column({ length: 64, nullable: true })
  resolved_by: string | null;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}