import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const KIT_EVENT_TYPES = [
  'created',
  'activated',
  'component_added',
  'component_removed',
  'pricing_updated',
  'assembly_created',
  'assembly_started',
  'assembly_completed',
  'assembly_cancelled',
] as const;
export type KitEventType = (typeof KIT_EVENT_TYPES)[number];

/** Append-only audit timeline for a kit definition and its builds. */
@Entity('kit_events')
@Check(
  'CHK_kit_event_type',
  "event_type IN ('created','activated','component_added','component_removed','pricing_updated','assembly_created','assembly_started','assembly_completed','assembly_cancelled')",
)
@Index('IDX_kit_event_kit', ['organization_id', 'kit_id', 'created_at'])
export class KitEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  kit_id: string;

  @Column({ type: 'varchar', length: 24 })
  event_type: KitEventType;

  @Column({ length: 240, default: '' })
  summary: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
