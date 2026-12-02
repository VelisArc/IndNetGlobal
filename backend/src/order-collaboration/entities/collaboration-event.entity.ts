import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Append-only timeline shared by acknowledgements, ASNs and appointments. */
@Entity('order_collaboration_events')
@Index('IDX_collab_event_entity', ['organization_id', 'entity_type', 'entity_id', 'created_at'])
export class CollaborationEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  entity_type: string;

  @Column('uuid')
  entity_id: string;

  @Column({ length: 80 })
  event_type: string;

  @Column({ length: 500, default: '' })
  summary: string;

  @Column('uuid', { nullable: true })
  actor_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
