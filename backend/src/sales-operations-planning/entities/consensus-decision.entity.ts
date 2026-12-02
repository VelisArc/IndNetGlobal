import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CONSENSUS_DECISIONS = ['accept', 'rebalance', 'escalate', 'reject'] as const;
export type ConsensusDecisionType = (typeof CONSENSUS_DECISIONS)[number];

@Entity('sop_consensus_decision')
@Check('CHK_sop_consensus_decision', "decision IN ('accept','rebalance','escalate','reject')")
@Index('IDX_sop_consensus_org_cycle', ['organization_id', 'cycle_id', 'decided_at'])
export class ConsensusDecision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  cycle_id: string;

  @Column({ type: 'varchar', length: 16 })
  decision: ConsensusDecisionType;

  @Column({ type: 'text', default: '' })
  rationale: string;

  @Column('uuid', { nullable: true })
  decided_by: string | null;

  @Column({ nullable: true })
  decided_at: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  follow_up_tasks: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
