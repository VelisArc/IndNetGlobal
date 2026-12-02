import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CANDIDATE_STATUSES = ['open', 'confirmed', 'dismissed', 'merged'] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

/**
 * A pair of master records the matcher believes describe the same real-world
 * entity. A candidate is a *suggestion*: nothing is rewritten until an operator
 * confirms it and an explicit merge runs;
 */
@Entity('governance_duplicate_candidates')
@Check('CHK_governance_candidate_status', "status IN ('open','confirmed','dismissed','merged')")
@Index('UQ_governance_candidate_pair', ['organization_id', 'domain', 'record_a_id', 'record_b_id'], {
  unique: true,
})
@Index('IDX_governance_candidate_org_status', ['organization_id', 'status', 'domain'])
export class GovernanceDuplicateCandidate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  @Column({ length: 64 })
  record_a_id: string;

  @Column({ length: 500 })
  record_a_label: string;

  @Column({ length: 64 })
  record_b_id: string;

  @Column({ length: 500 })
  record_b_label: string;

  /** 0-1 similarity that produced this candidate. */
  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  similarity_score: number;

  @Column({ type: 'simple-json', nullable: true })
  reasons: Array<{ key: string; label: string; value: string; similarity: number }>;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: CandidateStatus;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column({ length: 64, nullable: true })
  resolved_by: string | null;

  @Column({ type: 'text', default: '' })
  resolution_notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
