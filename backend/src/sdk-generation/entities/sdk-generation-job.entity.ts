import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SDK_JOB_STATUS = ['queued', 'generating', 'completed', 'failed'] as const;

export type SdkJobStatus = (typeof SDK_JOB_STATUS)[number];

export const SDK_FORMAT = ['typescript', 'javascript', 'python', 'go', 'java', 'csharp'] as const;

export type SdkFormat = (typeof SDK_FORMAT)[number];

@Entity('sdk_generation_jobs')
@Index('IDX_sdk_jobs_org', ['organization_id'])
@Index('IDX_sdk_jobs_status', ['status'])
@Index('IDX_sdk_jobs_created', ['created_at'])
export class SdkGenerationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'queued',
  })
  status: SdkJobStatus;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'typescript',
  })
  format: SdkFormat;

  @Column({ length: 500 })
  spec_url: string;

  @Column({ length: 500, nullable: true })
  download_url: string | null;

  @Column('simple-json', { default: '{}' })
  files: Record<string, string>;

  @Column({ type: 'text', default: '' })
  error: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
