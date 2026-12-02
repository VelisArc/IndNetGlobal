import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const CLAIM_ACTIVITY_TYPES = [
  'note',
  'status',
  'filing',
  'evidence',
  'reserve',
  'settlement',
  'denial',
  'appeal',
  'assignment',
  'correspondence',
  'payment',
] as const;
export type ClaimActivityType = (typeof CLAIM_ACTIVITY_TYPES)[number];

/** Append-only timeline of everything that happens to a cargo claim. */
@Entity('fc_activities')
@Check(
  'CHK_fc_activity_type',
  "activity_type IN ('note','status','filing','evidence','reserve','settlement','denial','appeal','assignment','correspondence','payment')",
)
@Index('IDX_fc_activity_org_claim', ['organization_id', 'claim_id', 'created_at'])
@Index('IDX_fc_activity_org_type', ['organization_id', 'activity_type'])
export class ClaimActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  @Column({ type: 'varchar', length: 24, default: 'note' })
  activity_type: ClaimActivityType;

  @Column({ length: 240, default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}