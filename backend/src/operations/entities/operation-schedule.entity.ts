import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { TaskPriority } from './operation-task.entity';

export const SCHEDULE_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type ScheduleFrequency = typeof SCHEDULE_FREQUENCIES[number];

@Entity('operations_schedules')
@Index('IDX_operations_schedule_due', ['enabled', 'next_due_at', 'retry_after'])
@Index('IDX_operations_schedule_org', ['organization_id', 'created_at'])
@Index('UQ_operations_schedule_request', ['organization_id', 'client_request_id'], { unique: true })
export class OperationSchedule {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') creator_id: string;
  @Column('uuid') owner_id: string;
  @Column('uuid') client_request_id: string;
  @Column('varchar', { length: 64, select: false }) request_hash: string;
  @Column({ length: 200 }) title: string;
  @Column({ type: 'text', default: '' }) description: string;
  @Column('varchar', { length: 20, default: 'normal' }) priority: TaskPriority;
  @Column('uuid', { nullable: true }) assignee_id: string | null;
  @Column('varchar', { length: 20 }) frequency: ScheduleFrequency;
  @Column() next_due_at: Date;
  @Column() anchor_day: number;
  @Column({ type: 'simple-json', default: '[]' }) checklist: string[];
  @Column({ default: true }) enabled: boolean;
  @Column({ default: 1 }) version: number;
  @Column({ type: Date, nullable: true }) last_generated_at: Date | null;
  @Column({ type: Date, nullable: true }) retry_after: Date | null;
  @Column({ default: 0 }) failure_count: number;
  @Column('varchar', { length: 100, nullable: true }) last_error: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('operations_schedule_events')
@Index('IDX_operations_schedule_events', ['organization_id', 'schedule_id', 'created_at'])
export class OperationScheduleEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') schedule_id: string;
  @Column('uuid', { nullable: true }) actor_id: string | null;
  @Column('varchar', { length: 30 }) kind: string;
  @Column({ type: 'simple-json', nullable: true }) details: Record<string, unknown> | null;
  @CreateDateColumn() created_at: Date;
}
