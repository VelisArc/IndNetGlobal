import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A policy that says what the organisation does when an error budget is
 * consumed. This is what turns an SLO from a dashboard number into a decision
 * rule: burn through the budget and reliability work outranks feature work.
 */
@Entity('reliability_error_budget_policies')
@Index(['organization_id', 'service_name', 'active'])
export class ErrorBudgetPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  service_name: string;

  /** Burn rate above which the policy enters its first stage. */
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 1 })
  warn_burn_rate: number;

  /** Burn rate above which new feature deploys for this service are frozen. */
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 2 })
  freeze_burn_rate: number;

  /** Burn rate that escalates to an incident review. */
  @Column({ type: 'decimal', precision: 12, scale: 6, default: 10 })
  escalate_burn_rate: number;

  /** Action taken at the warn threshold. */
  @Column({ length: 40, default: 'notify' })
  warn_action: 'notify' | 'notify_on_call' | 'page' | 'none';

  /** Action taken at the freeze threshold. */
  @Column({ length: 40, default: 'freeze_deploys' })
  freeze_action: 'freeze_deploys' | 'notify' | 'none';

  /** Action taken at the escalate threshold. */
  @Column({ length: 40, default: 'open_incident' })
  escalate_action: 'open_incident' | 'notify' | 'none';

  @Column({ default: true })
  active: boolean;

  @Column({ length: 500, nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}