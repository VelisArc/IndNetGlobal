import { Column, Entity, PrimaryColumn } from 'typeorm';

// One bounded row per job, shared by all application instances.
@Entity('scheduled_job_health')
export class ScheduledJobHealth {
  @PrimaryColumn('varchar', { length: 64 }) name: string;
  @Column('bigint') last_started_at: string;
  @Column('bigint') last_finished_at: string;
  @Column('bigint', { nullable: true }) last_success_at: string | null;
  @Column('bigint', { nullable: true }) last_failure_at: string | null;
  @Column('integer', { default: 0 }) consecutive_failures: number;
  @Column('integer') duration_ms: number;
}
