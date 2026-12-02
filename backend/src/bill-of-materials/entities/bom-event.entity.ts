import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('bom_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityId'])
export class BomEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 40 })
  entityType!: string;

  @Column({ name: 'entity_id' })
  entityId!: string;

  @Column({ name: 'event_type', length: 60 })
  eventType!: string;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'simple-json', nullable: true })
  metadata?: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
