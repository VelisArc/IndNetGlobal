import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('customs_events')
@Index(['organizationId'])
@Index(['organizationId', 'declarationId'])
export class CustomsEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'declaration_id' })
  declarationId!: string;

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
