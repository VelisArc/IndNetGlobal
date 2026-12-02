import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ReportJobStatus } from '../embedded-reporting-enums';

/**
 * A single report generation job — tracks execution status, output artifact,
 * and any error. Jobs are produced both on-demand and from schedules.
 */
@Entity('embedded_report_jobs')
@Index(['report_id'])
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class ReportJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'report_id', type: 'uuid' })
  report_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({
    type: 'enum',
    enum: ReportJobStatus,
    default: ReportJobStatus.PENDING,
  })
  status: ReportJobStatus;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, unknown>;

  @Column({ name: 'output_url', length: 500, nullable: true })
  output_url: string;

  @Column({ name: 'file_size', type: 'int', default: 0 })
  file_size: number;

  @Column({ name: 'page_count', type: 'int', default: 0 })
  page_count: number;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  started_at: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
