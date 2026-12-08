import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const EVALUATION_DECISION = ['allow', 'deny', 'warn'] as const;
export type EvaluationDecision = (typeof EVALUATION_DECISION)[number];

/**
 * An immutable evaluation record. These rows are the compliance evidence trail:
 * who asked, what context they supplied, which rule fired and why.
 */
@Entity('policy_evaluations')
@Index('IDX_policy_eval_org_created', ['organization_id', 'created_at'])
@Index('IDX_policy_eval_org_subject', ['organization_id', 'subject_type', 'subject_id'])
export class PolicyEvaluation {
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

  /** Context supplied by the caller. Truncated at 16 KB by the service. */
  @Column({ type: 'simple-json', default: '{}' })
  input: Record<string, unknown>;

  @Column({ length: 10, default: 'deny' })
  decision: EvaluationDecision;

  /** The rule that decided the outcome, or null when the default applied. */
  @Column({ length: 120, nullable: true })
  decided_by: string;

  @Column({ type: 'simple-json', default: '[]' })
  matched_rules: string[];

  @Column({ type: 'simple-json', default: '[]' })
  rule_results: Array<Record<string, unknown>>;

  @Column({ length: 60, nullable: true })
  exception_id: string;

  /** Set when the caller used simulate mode: the record is not enforced. */
  @Column({ default: false })
  simulated: boolean;

  @Column({ type: 'int', default: 0 })
  evaluation_ms: number;

  @Column({ length: 120, nullable: true })
  evaluated_by: string;

  @CreateDateColumn()
  created_at: Date;
}