import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum EventLogFormat {
  XES = 'xes',
  CSV = 'csv',
  JSON = 'json',
  PARQUET = 'parquet',
  DATABASE = 'database',
  CUSTOM = 'custom',
}

export enum EventLogStatus {
  UPLOADING = 'uploading',
  PROCESSING = 'processing',
  READY = 'ready',
  ERROR = 'error',
  ARCHIVED = 'archived',
}

export enum EventLogSource {
  MANUAL_UPLOAD = 'manual_upload',
  SYSTEM_INTEGRATION = 'system_integration',
  API_IMPORT = 'api_import',
  SCHEDULED_EXTRACT = 'scheduled_extract',
  STREAMING = 'streaming',
}

@Entity('event_logs')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'source'])
export class EventLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: EventLogFormat,
  })
  format: EventLogFormat;

  @Column({
    type: 'enum',
    enum: EventLogStatus,
    default: EventLogStatus.UPLOADING,
  })
  status: EventLogStatus;

  @Column({
    type: 'enum',
    enum: EventLogSource,
    default: EventLogSource.MANUAL_UPLOAD,
  })
  source: EventLogSource;

  @Column({ type: 'jsonb', nullable: true })
  sourceConfig: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  filePath: string;

  @Column({ type: 'bigint', default: 0 })
  fileSizeBytes: number;

  @Column({ type: 'text', nullable: true })
  checksum: string;

  @Column({ type: 'jsonb', default: {} })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  columnMapping: Record<string, any>;

  @Column({ default: 'caseId' })
  caseIdColumn: string;

  @Column({ default: 'activity' })
  activityColumn: string;

  @Column({ default: 'timestamp' })
  timestampColumn: string;

  @Column({ default: 'resource' })
  resourceColumn: string;

  @Column({ type: 'jsonb', default: [] })
  attributeColumns: string[];

  @Column({ type: 'bigint', default: 0 })
  totalEvents: number;

  @Column({ type: 'bigint', default: 0 })
  totalCases: number;

  @Column({ type: 'bigint', default: 0 })
  totalActivities: number;

  @Column({ nullable: true })
  startDate: Date;

  @Column({ nullable: true })
  endDate: Date;

  @Column({ type: 'jsonb', default: {} })
  statistics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lastError: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}