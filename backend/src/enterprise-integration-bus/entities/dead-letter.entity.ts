import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type DeadLetterResolution = 'replayed' | 'discarded' | 'corrected';

/**
 * Dead-letter queue for messages that failed delivery or processing.
 *
 * Failed messages are moved here after exhausting retries, with the original
 * payload and error preserved so operators can replay or correct them.
 */
@Entity('eib_dead_letters')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'failed_at'])
@Index(['original_message_id'])
@Index(['created_at'])
export class DeadLetter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, nullable: true })
  original_message_id: string;

  @Column({ length: 200 })
  topic: string;

  @Column({ length: 200, nullable: true })
  subject: string;

  @Column('simple-json')
  payload: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  headers: Record<string, any>;

  @Column({ type: 'text' })
  error: string;

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ length: 20, default: 'open' })
  status: string;

  @Column({ length: 20, nullable: true })
  resolution: DeadLetterResolution;

  @Column({ type: Date, nullable: true })
  failed_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ length: 100, nullable: true })
  resolved_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
