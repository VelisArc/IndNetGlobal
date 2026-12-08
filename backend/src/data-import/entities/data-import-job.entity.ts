import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { ImportEntityType } from './data-import-template.entity';

export const DATA_IMPORT_JOB_STATUSES = [
  'pending',
  'parsing',
  'validating',
  'validated',
  'committing',
  'committed',
  'failed',
  'cancelled',
] as const;

export type DataImportJobStatus = (typeof DATA_IMPORT_JOB_STATUSES)[number];

@Entity('data_import_jobs')
@Index(['organization_id'])
@Index(['status'])
@Index(['entity_type'])
@Index(['created_at'])
export class DataImportJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  template_id: string;

  @Column({ length: 100 })
  entity_type: ImportEntityType;

  @Column({ length: 300 })
  file_name: string;

  @Column({ default: 0 })
  file_size: number;

  @Column({ default: 'pending', length: 30 })
  status: DataImportJobStatus;

  @Column({ default: 0 })
  total_rows: number;

  @Column({ default: 0 })
  valid_rows: number;

  @Column({ default: 0 })
  error_rows: number;

  @Column({ default: 0 })
  committed_rows: number;

  @Column({ type: 'simple-json', nullable: true })
  error_summary: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  source_columns: string[];

  @Column({ nullable: true, type: Date })
  started_at: Date;

  @Column({ nullable: true, type: Date })
  completed_at: Date;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @Column({ name: 'rows', type: 'jsonb', nullable: true })
  rows: any;
}
