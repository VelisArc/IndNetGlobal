import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DECISION_REVIEW_OUTCOME = [
  'approve',
  'reject',
  'request_changes',
  'abstain',
] as const;
export type DecisionReviewOutcome = (typeof DECISION_REVIEW_OUTCOME)[number];

/**
 * A stakeholder review of a decision. Reviews gate the transition into
 * `approved` / `rejected`, and the review log is preserved even after the
 * decision is later superseded.
 */
@Entity('decision_reviews')
@Index('IDX_decision_review_org', ['organization_id', 'decision_id'])
export class DecisionReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  decision_id: string;

  /** Option the reviewer voted for, when the review selects among options. */
  @Column({ length: 120, nullable: true })
  option_id: string;

  @Column({ length: 120, nullable: true })
  reviewer_user_id: string;

  @Column({ length: 20, default: 'abstain' })
  outcome: DecisionReviewOutcome;

  @Column({ type: 'text', nullable: true })
  comments: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}