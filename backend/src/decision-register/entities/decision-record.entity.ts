import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DECISION_STATUS = [
  'proposed',
  'under_review',
  'approved',
  'rejected',
  'superseded',
  'archived',
] as const;
export type DecisionStatus = (typeof DECISION_STATUS)[number];

export const DECISION_CATEGORY = [
  'strategic',
  'technical',
  'financial',
  'operational',
  'product',
  'compliance',
] as const;
export type DecisionCategory = (typeof DECISION_CATEGORY)[number];

export const DECISION_IMPACT = ['low', 'medium', 'high', 'critical'] as const;
export type DecisionImpact = (typeof DECISION_IMPACT)[number];

/**
 * An architecture / business decision record (ADR style). Supersession chains are
 * modelled with `superseded_by` so the full history of a decision space stays
 * queryable rather than being overwritten.
 */
@Entity('decision_records')
@Index('IDX_decision_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_decision_org_category', ['organization_id', 'category'])
@Index('IDX_decision_org_review', ['organization_id', 'review_due_date'])
export class DecisionRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Stable human identifier, e.g. "ADR-0042". */
  @Column({ length: 40, nullable: true })
  reference: string;

  @Column({ length: 240 })
  title: string;

  /** The question the decision answers. */
  @Column({ type: 'text', nullable: true })
  question: string;

  @Column({ type: 'text', nullable: true })
  context: string;

  /** The concluded decision. */
  @Column({ type: 'text', nullable: true })
  decision: string;

  @Column({ type: 'text', nullable: true })
  rationale: string;

  @Column({ type: 'text', nullable: true })
  consequences: string;

  @Column({ length: 20, default: 'proposed' })
  status: DecisionStatus;

  @Column({ length: 20, default: 'operational' })
  category: DecisionCategory;

  @Column({ length: 10, default: 'medium' })
  impact: DecisionImpact;

  @Column({ length: 120, nullable: true })
  owner_user_id: string;

  @Column({ type: Date, nullable: true })
  decision_date: Date;

  @Column({ type: Date, nullable: true })
  review_due_date: Date;

  /** Outcome observed at review time. */
  @Column({ type: 'text', nullable: true })
  outcome: string;

  /** -1 to 1: negative means the decision turned out worse than expected. */
  @Column({ type: 'decimal', precision: 4, scale: 2, default: 0 })
  outcome_score: number;

  /** Decision this one replaces. */
  @Column({ length: 120, nullable: true })
  superseded_by: string;

  @Column({ type: 'simple-json', default: '[]' })
  stakeholders: string[];

  @Column({ type: 'simple-json', default: '[]' })
  linked_records: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ length: 120, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}