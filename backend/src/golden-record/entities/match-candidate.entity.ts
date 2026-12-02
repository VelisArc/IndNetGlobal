import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { MatchStatus } from '../golden-record-enums';

/**
 * A proposed match between a golden record and a source record, with a
 * confidence score and reasons. Matches require review before merging.
 */
@Entity('match_candidates')
@Index(['organization_id', 'golden_record_id'])
@Index(['organization_id', 'source_record_id'])
@Index(['match_status'])
export class MatchCandidate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'golden_record_id', type: 'uuid' })
  golden_record_id: string;

  @Column({ name: 'source_record_id', type: 'uuid' })
  source_record_id: string;

  @Column({
    type: 'enum',
    enum: MatchStatus,
    default: MatchStatus.POTENTIAL,
  })
  match_status: MatchStatus;

  @Column({ name: 'confidence_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ name: 'match_reasons', type: 'jsonb', nullable: true })
  match_reasons: string[];

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewed_by: string;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewed_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
