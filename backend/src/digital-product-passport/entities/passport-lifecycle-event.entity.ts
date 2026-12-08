import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const PASSPORT_EVENT_TYPE = [
  'manufacture',
  'sale',
  'repair',
  'refurbish',
  'resale',
  'transfer',
  'maintenance',
  'recycle',
  'dispose',
  'inspection',
] as const;
export type PassportEventType = (typeof PASSPORT_EVENT_TYPE)[number];

@Entity('passport_lifecycle_events')
@Index('IDX_passport_events_org_passport', ['organization_id', 'passport_id'])
export class PassportLifecycleEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  passport_id: string;

  @Column({ type: 'varchar', length: 32 })
  event_type: PassportEventType;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  location: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  actor_name: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  event_data: Record<string, unknown>;

  @Column({ type: 'timestamptz' })
  occurred_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
