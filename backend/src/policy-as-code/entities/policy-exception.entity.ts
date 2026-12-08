import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EXCEPTION_STATUS = [
  'pending',
  'active',
  'expired',
  'revoked',
] as const;
export type ExceptionStatus = (typeof EXCEPTION_STATUS)[number];

/**
 * A scoped, time-boxed exemption from a policy for one subject. Exceptions always
 * expire; they are never indefinite, so a granted exception is a short-lived,
 * auditable deviation with an owner who has to renew it deliberately.
 */
@Entity('policy_exceptions')
@Index('IDX_policy_exception_org', ['organization_id', 'subject_type', 'subject_id'])
@Index('IDX_policy_exception_policy', ['organization_id', 'policy_id', 'status'])
export class PolicyException {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  policy_id: string;

  @Column({ length: 120 })
  subject_type: string;

  @Column({ length: 120, nullable: true })
  subject_id: string;

  /** Business justification, required for the audit trail. */
  @Column({ type: 'text', nullable: true })
  reason: string;

  /** Limits the exception to specific rules; empty means the whole policy. */
  @Column({ type: 'simple-json', default: '[]' })
  rule_ids: string[];

  @Column({ length: 20, default: 'pending' })
  status: ExceptionStatus;

  @Column({ type: Date, nullable: true })
  valid_from: Date;

  @Column({ type: Date, nullable: true })
  valid_until: Date;

  @Column({ length: 120, nullable: true })
  requested_by: string;

  @Column({ length: 120, nullable: true })
  granted_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}