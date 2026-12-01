import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type MergeProposalStatus = 'pending' | 'approved' | 'rejected' | 'executed';

/**
 * Merge proposals let data stewards review and approve combining two golden
 * records into one, with attribute-level conflict resolution.
 */
@Entity('mdm_merge_proposals')
@Index(['organization_id', 'domain', 'status'])
@Index(['organization_id', 'source_golden_id'])
@Index(['organization_id', 'target_golden_id'])
@Index(['created_at'])
export class MergeProposal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  domain: string;

  @Column({ length: 100 })
  source_golden_id: string;

  @Column({ length: 100 })
  target_golden_id: string;

  /**
   * Proposed surviving attributes after merge (field -> value).
   */
  @Column('simple-json')
  proposed_attributes: Record<string, any>;

  @Column({ length: 20, default: 'pending' })
  status: MergeProposalStatus;

  @Column({ type: 'simple-json', nullable: true })
  conflicts: Record<string, any>;

  @Column({ length: 100, nullable: true })
  decided_by: string;

  @Column({ type: Date, nullable: true })
  decided_at: Date;

  @Column({ type: 'text', nullable: true })
  decision_note: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
