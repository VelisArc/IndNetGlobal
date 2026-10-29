import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/** Persisted platform broadcast history (survives restarts/deploys). */
@Entity('platform_broadcasts')
@Index(['created_at'])
export class PlatformBroadcast {
  @PrimaryColumn({ length: 64 })
  id: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ length: 20, default: 'normal' })
  priority: string;

  @Column({ length: 40, default: 'all' })
  audience: string;

  @Column({ length: 20, default: 'in_app' })
  channel: string;

  @Column({ nullable: true })
  sent_by: string;

  @Column({ nullable: true, length: 200 })
  author_name: string;

  @Column({ type: 'int', default: 0 })
  recipient_count: number;

  @CreateDateColumn()
  created_at: Date;
}
