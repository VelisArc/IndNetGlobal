import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A proposal to merge multiple source records into (or update) a golden
 * record. Requires approval before being applied.
 */
@Entity('merge_proposals')
@Index(['organization_id', 'golden_record_id'])
@Index(['status'])
export class MergeProposal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'golden_record_id', type: 'uuid' })
  golden_record_id: string;

  @Column({ name: 'candidate_record_ids', type: 'jsonb', nullable: true })
  candidate_record_ids: string[];

  @Column({ type: 'jsonb', nullable: true })
  proposed_attributes: Record<string, unknown>;

  @Column({ name: 'status', length: 20, default: 'pending' })
  status: string;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @Column({ name: 'applied_at', type: 'timestamptz', nullable: true })
  applied_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
