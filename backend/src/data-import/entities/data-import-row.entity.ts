import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { DataImportJob } from './data-import-job.entity';

export const DATA_IMPORT_ROW_STATUSES = [
  'pending',
  'valid',
  'error',
  'skipped',
  'committed',
] as const;

export type DataImportRowStatus = (typeof DATA_IMPORT_ROW_STATUSES)[number];

@Entity('data_import_rows')
@Index(['job_id'])
@Index(['status'])
@Index(['row_number'])
export class DataImportRow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  job_id: string;

  @ManyToOne(() => DataImportJob, (job) => job.rows, { onDelete: 'CASCADE' })
  job: DataImportJob;

  @Column()
  row_number: number;

  @Column({ type: 'simple-json' })
  raw_row: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  mapped_row: Record<string, any>;

  @Column({ default: 'pending', length: 20 })
  status: DataImportRowStatus;

  @Column({ type: 'simple-json', nullable: true })
  errors: Record<string, string[]>;

  @Column({ nullable: true })
  committed_entity_id: string;

  @Column({ length: 100, nullable: true })
  committed_entity_type: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
