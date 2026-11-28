import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ReportType {
  STANDARD = 'standard',
  AD_HOC = 'ad_hoc',
  SCHEDULED = 'scheduled',
  BURST = 'burst',
  SNAPSHOT = 'snapshot',
  REGULATORY = 'regulatory',
  BOARD = 'board',
  OPERATIONAL = 'operational',
}

export enum ReportStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum ReportFormat {
  PDF = 'pdf',
  EXCEL = 'excel',
  CSV = 'csv',
  HTML = 'html',
  JSON = 'json',
  WORD = 'word',
  POWERPOINT = 'powerpoint',
}

export enum ReportDeliveryMethod {
  EMAIL = 'email',
  DOWNLOAD = 'download',
  API = 'api',
  SHAREPOINT = 'sharepoint',
  SFTP = 'sftp',
  PRINT = 'print',
}

@Entity('bi_reports')
@Index(['organizationId', 'reportNumber'], { unique: true })
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'ownerId'])
export class Report {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'report_number', type: 'varchar', length: 50 })
  @Index()
  reportNumber: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ReportType,
    default: ReportType.STANDARD,
  })
  type: ReportType;

  @Column({
    type: 'enum',
    enum: ReportStatus,
    default: ReportStatus.DRAFT,
  })
  status: ReportStatus;

  @Column({ name: 'default_format',
    type: 'enum',
    enum: ReportFormat,
    default: ReportFormat.PDF,
  })
  defaultFormat: ReportFormat;

  @Column({ name: 'available_formats', type: 'jsonb', nullable: true })
  availableFormats: ReportFormat[];

  @Column({ type: 'jsonb', nullable: true })
  template: {
    content: string;
    parameters: Array<{
      name: string;
      type: string;
      required: boolean;
      default?: any;
      description: string;
    }>;
    sections: Array<{
      name: string;
      content: string;
      order: number;
      widgets: string[];
    }>;
  };

  @Column({ name: 'data_sources', type: 'jsonb', nullable: true })
  dataSources: Array<{
    datasetId: string;
    query: string;
    parameters: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';
    cron_expression?: string;
    timezone: string;
    startDate?: Date;
    endDate?: Date;
    nextRunAt?: Date;
    parameters?: Record<string, any>;
    delivery: {
      method: ReportDeliveryMethod;
      config: Record<string, any>;
      recipients: Array<{
        type: 'user' | 'email' | 'group';
        identifier: string;
        format: ReportFormat;
      }>;
    };
  };

  @Column({ name: 'burst_config', type: 'jsonb', nullable: true })
  burstConfig: {
    enabled: boolean;
    dimension: string;
    values: string[];
    deliveryPerValue: boolean;
  };

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  @Index()
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  permissions: {
    viewers: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
    editors: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
    owners: Array<{ type: 'user' | 'role' | 'team'; identifier: string }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
