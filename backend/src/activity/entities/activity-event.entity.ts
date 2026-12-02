import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Append-only operational ledger;
 *
 * The audit log records deliberate business events (a quote approved, an
 * organisation verified). This ledger records every mutating HTTP request as
 * well, so an owner can always answer "who changed this, from where, and when"
 * even for actions that do not have a bespoke audit entry yet;
 *
 * Actor name, email and role are snapshotted at write time so the trail stays
 * readable after a member is renamed or removed;
 */
@Entity('activity_events')
@Index(['organization_id', 'created_at'])
@Index(['actor_user_id', 'created_at'])
@Index(['resource_type', 'resource_id'])
export class ActivityEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ nullable: true })
  organization_id: string;

  @Index()
  @Column({ nullable: true })
  actor_user_id: string;

  @Column({ nullable: true, length: 200 })
  actor_name: string;

  @Column({ nullable: true, length: 255 })
  actor_email: string;

  @Column({ nullable: true, length: 50 })
  actor_role: string;

  @Column({ length: 10 })
  method: string;

  @Column({ length: 500 })
  path: string;

  @Column({ length: 50 })
  action: string;

  @Column({ nullable: true, length: 100 })
  resource_type: string;

  @Column({ nullable: true, length: 100 })
  resource_id: string;

  @Column({ nullable: true })
  status_code: number;

  @Column({ nullable: true })
  duration_ms: number;

  @Column({ nullable: true, length: 200 })
  ip_address: string;

  @Column({ nullable: true, length: 500 })
  user_agent: string;

  @Column({ nullable: true, length: 100 })
  request_id: string;

  @CreateDateColumn()
  created_at: Date;
}

