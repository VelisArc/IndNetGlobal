import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type ReplayStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

/**
 * Message replay job definitions.
 *
 * Operators can replay messages from a topic (optionally filtered by time
 * range and status) back onto the bus for reprocessing.
 */
@Entity('eib_message_replays')
@Index(['organization_id', 'status'])
@Index(['created_at'])
@Index(['completed_at'])
export class MessageReplay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 200 })
  source_topic: string;

  @Column({ type: 'simple-json', nullable: true })
  filter: Record<string, any>;

  @Column({ length: 20, default: 'queued' })
  status: ReplayStatus;

  @Column({ type: 'int', default: 0 })
  total: number;

  @Column({ type: 'int', default: 0 })
  processed: number;

  @Column({ type: 'int', default: 0 })
  succeeded: number;

  @Column({ type: 'int', default: 0 })
  failed: number;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
