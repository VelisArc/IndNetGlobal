import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SEGMENT_ENTITY_TYPES = [
  'customer',
  'supplier',
  'lead',
  'contact',
] as const;
export type SegmentEntityType = (typeof SEGMENT_ENTITY_TYPES)[number];

export const SEGMENT_STATUSES = ['draft', 'active', 'archived'] as const;
export type SegmentStatus = (typeof SEGMENT_STATUSES)[number];

/**
 * A rule-based audience segment. `rules` is a JSON document of the shape
 * `{ "logic": "and"|"or", "rules": [{ "field", "op", "value" }] }` evaluated
 * against recipient records by the pure matcher in campaign-math.util.
 */
@Entity('campaign_segments')
@Check(
  'CHK_segment_entity_type',
  "entity_type IN ('customer','supplier','lead','contact')",
)
@Check('CHK_segment_status', "status IN ('draft','active','archived')")
@Index('UQ_campaign_segment_number', ['organization_id', 'segment_number'], {
  unique: true,
})
@Index('IDX_campaign_segment_org', ['organization_id', 'status'])
export class CampaignSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  segment_number: string;

  @Column({ length: 240 })
  name: string;

  @Column({ type: 'varchar', length: 16 })
  entity_type: SegmentEntityType;

  @Column({ type: 'simple-json' })
  rules: Record<string, any>;

  @Column({ type: 'varchar', length: 12, default: 'draft' })
  status: SegmentStatus;

  @Column({ type: 'integer', default: 0 })
  last_count: number;

  @Column({ type: Date, nullable: true })
  last_evaluated_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
