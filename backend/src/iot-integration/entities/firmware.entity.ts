import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { DeviceEntity } from './device.entity';
import { DeviceTemplateEntity } from './device-template.entity';

export enum FirmwareStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum FirmwareUpdateStatus {
  PENDING = 'pending',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  DOWNLOADING = 'downloading',
  VERIFYING = 'verifying',
  INSTALLING = 'installing',
  REBOOTING = 'rebooting',
  COMPLETED = 'completed',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
  CANCELLED = 'cancelled',
}

export enum UpdateStrategy {
  IMMEDIATE = 'immediate',
  SCHEDULED = 'scheduled',
  STAGED = 'staged',
  CANARY = 'canary',
  BLUE_GREEN = 'blue_green',
  MAINTENANCE_WINDOW = 'maintenance_window',
}

export interface FirmwareMetadata {
  version: string;
  previousVersion?: string;
  releaseDate: string;
  changelog: string;
  description?: string;
  downloadUrl: string;
  checksum: string;
  checksumAlgorithm: 'md5' | 'sha1' | 'sha256' | 'sha512';
  sizeBytes: number;
  supportedHardware?: string[];
  requiredVersion?: string;
  breakingChanges?: boolean;
  securityUpdate?: boolean;
  releaseNotesUrl?: string;
}

export interface FirmwareUpdateCampaign {
  name: string;
  description?: string;
  strategy: UpdateStrategy;
  targetGroups?: string[];
  targetDevices?: string[];
  exclusionDevices?: string[];
  schedule?: {
    startAt: string;
    endAt?: string;
    timezone: string;
    maintenanceWindows?: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    }>;
  };
  stagedRollout?: {
    stages: Array<{
      name: string;
      percentage: number;
      durationHours: number;
      successCriteria?: {
        minSuccessRate: number;
        maxErrorRate: number;
      };
    }>;
    autoPromote: boolean;
  };
  canaryConfig?: {
    deviceIds: string[];
    durationHours: number;
    successCriteria: {
      minSuccessRate: number;
      maxErrorRate: number;
    };
  };
  notifications?: {
    onStart: boolean;
    onProgress: boolean;
    onComplete: boolean;
    onFailure: boolean;
    channels: string[];
  };
}

export interface DeviceUpdateStatus {
  deviceId: string;
  status: FirmwareUpdateStatus;
  currentVersion: string;
  targetVersion: string;
  progress?: number;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  retryCount: number;
  lastAttemptAt?: string;
}

@Entity('iot_firmware')
@Index(['organizationId', 'status'])
@Index(['templateId'])
export class FirmwareEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organizationId: string;

  @Column({ name: 'template_id' })
  templateId: string;

  @Column({ type: 'jsonb' })
  metadata: FirmwareMetadata;

  @Column({ type: 'enum', enum: FirmwareStatus, default: FirmwareStatus.DRAFT })
  status: FirmwareStatus;

  @Column({ name: 'campaign', type: 'jsonb', nullable: true })
  campaign: FirmwareUpdateCampaign;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date;

  @Column({ name: 'deprecated_at', type: 'timestamptz', nullable: true })
  deprecatedAt: Date;

  @Column({ name: 'replacement_firmware_id', type: 'uuid', nullable: true })
  replacementFirmwareId: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => DeviceTemplateEntity, (template) => template.firmwareVersions)
  @JoinColumn({ name: 'template_id' })
  template: DeviceTemplateEntity;

  @OneToMany(() => DeviceEntity, (device) => device.currentFirmware)
  devices: DeviceEntity[];
}
