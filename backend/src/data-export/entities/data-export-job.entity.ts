import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type DataExportFormat = 'csv' | 'xlsx' | 'json';
export type DataExportStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

@Entity('data_export_jobs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class DataExportJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by?: string;

  @Column({ type: 'varchar', length: 100 })
  module!: string;

  @Column({ type: 'varchar', length: 100 })
  entity!: string;

  @Column({ type: 'varchar', length: 20 })
  format: DataExportFormat = 'csv';

  @Column({ type: 'varchar', length: 20, default: 'queued' })
  status: DataExportStatus = 'queued';

  @Column({ type: 'simple-json', nullable: true })
  filters?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  columns?: string[];

  @Column({ type: 'int', default: 0 })
  row_count!: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  file_path?: string;

  @Column({ type: 'text', nullable: true })
  error?: string;

  @Column({ type: Date, nullable: true })
  started_at?: Date;

  @Column({ type: Date, nullable: true })
  completed_at?: Date;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
