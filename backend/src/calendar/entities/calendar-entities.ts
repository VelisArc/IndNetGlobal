import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export type CalendarEventStatus = 'scheduled' | 'confirmed' | 'cancelled' | 'completed';
export type CalendarEventType = 'meeting' | 'call' | 'appointment' | 'task' | 'reminder';

@Entity('calendar_events')
@Index(['organization_id', 'start_at'])
@Index(['organization_id', 'user_id'])
@Index(['organization_id', 'status'])
export class CalendarEvent {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36, nullable: true }) user_id: string | null;

  @Column({ length: 36, nullable: true }) team_id: string | null;

  @Column({ length: 200 }) title: string;

  @Column({ type: 'text', nullable: true }) description: string | null;

  @Column({ type: 'varchar', length: 40, default: 'meeting' }) type: CalendarEventType;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' }) status: CalendarEventStatus;

  @Column() start_at: Date;

  @Column() end_at: Date;

  @Column({ length: 100, nullable: true }) time_zone: string | null;

  @Column({ type: 'simple-json', default: '[]' }) attendees: Array<{ user_id: string; email: string; name: string; status: 'invited' | 'accepted' | 'declined' | 'tentative' }>;

  @Column({ length: 300, nullable: true }) location: string | null;

  @Column({ type: 'simple-json', nullable: true }) video_call: Record<string, any> | null;

  @Column({ type: 'int', default: 0 }) reminder_minutes: number;

  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('calendar_reminders')
@Index(['organization_id', 'event_id'])
@Index(['organization_id', 'sent_at'])
export class CalendarReminder {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) event_id: string;

  @Column({ length: 36 }) user_id: string;

  @Column({ type: 'int' }) minutes_before: number;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: 'pending' | 'sent' | 'failed';

  @Column({ nullable: true }) sent_at: Date | null;

  @CreateDateColumn() created_at: Date;
}
