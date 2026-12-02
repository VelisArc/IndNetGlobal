import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type AnalyticsReportType = 'sales' | 'procurement' | 'inventory' | 'quality' | 'support' | 'finance' | 'custom';
export type AnalyticsReportFormat = 'json' | 'csv' | 'pdf' | 'xlsx';
export type AnalyticsReportStatus = 'draft' | 'scheduled' | 'running' | 'completed' | 'failed';

@Entity('custom_analytics_reports')
@Index(['organization_id', 'type', 'status'])
@Index(['organization_id', 'created_at'])
export class AnalyticsReport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by?: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator?: User;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 30 })
  type: AnalyticsReportType = 'custom';

  @Column({ type: 'varchar', length: 20, default: 'json' })
  format: AnalyticsReportFormat = 'json';

  @Column({ type: 'simple-json' })
  config!: Record<string, any>;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: AnalyticsReportStatus = 'draft';

  @Column({ type: 'text', nullable: true })
  schedule_cron?: string;

  @Column({ type: 'boolean', default: false })
  is_scheduled!: boolean;

  @Column({ type: 'boolean', default: false })
  is_public!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  last_result?: Record<string, any>;

  @Column({ type: Date, nullable: true })
  last_run_at?: Date;

  @Column({ type: 'int', default: 0 })
  run_count!: number;

  @Column({ type: 'text', nullable: true })
  last_error?: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  file_path?: string;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
