import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Immutable snapshot of a domain's quality at a point in time;
 *
 * Assessments are never updated: the workspace shows a trend, so overwriting a
 * previous run would silently rewrite history. Every new POST creates a new row;
 */
@Entity('governance_assessments')
@Index('IDX_governance_assessment_org_domain', ['organization_id', 'domain', 'created_at'])
export class GovernanceAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  /** Composite 0-100 score. */
  @Column({ type: 'decimal', precision: 5, scale: 1, default: 0 })
  score: number;

  @Column({ length: 2, default: 'F' })
  grade: string;

  @Column({ type: 'int', default: 0 })
  records_evaluated: number;

  @Column({ type: 'int', default: 0 })
  records_passed: number;

  @Column({ type: 'int', default: 0 })
  total_issues: number;

  /** Weighted issue points (severity weight x failures). */
  @Column({ type: 'decimal', precision: 12, scale: 1, default: 0 })
  total_cost: number;

  @Column({ type: 'simple-json', nullable: true })
  dimension_scores: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  rule_results: Array<Record<string, unknown>>;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
