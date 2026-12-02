import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const COLLECTION_ACTIVITY_TYPES = [
  'note',
  'call',
  'email',
  'escalation',
  'promise',
  'notice',
  'status',
] as const;
export type CollectionActivityType =
  (typeof COLLECTION_ACTIVITY_TYPES)[number];

/** Append-only timeline of collector interactions on a case. */
@Entity('collection_activities')
@Check(
  'CHK_collection_activity_type',
  "activity_type IN ('note','call','email','escalation','promise','notice','status')",
)
@Index('IDX_collection_activity_case', ['organization_id', 'case_id', 'created_at'])
export class CollectionActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  case_id: string;

  @Column({ type: 'varchar', length: 16 })
  activity_type: CollectionActivityType;

  @Column({ length: 240, default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
