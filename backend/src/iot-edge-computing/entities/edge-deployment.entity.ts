import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeploymentStatus {
  PENDING = 'pending',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  FAILED = 'failed',
  ROLLING_BACK = 'rolling_back',
  ROLLED_BACK = 'rolled_back',
  DELETING = 'deleting',
}

export enum DeploymentType {
  FIRMWARE_UPDATE = 'firmware_update',
  SOFTWARE_UPDATE = 'software_update',
  CONFIG_UPDATE = 'config_update',
  SCRIPT_EXECUTION = 'script_execution',
  CERTIFICATE_UPDATE = 'certificate_update',
}

@Entity({ name: 'iot_edge_deployment' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'device_id'])
@Index(['organization_id', 'created_at'])
export class EdgeDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'device_id' })
  deviceId: string;

  @Column({ type: 'varchar', length: 200, name: 'device_name', nullable: true })
  deviceName: string | null;

  @Column({
    type: 'enum',
    enum: DeploymentType,
    name: 'deployment_type',
  })
  deploymentType: DeploymentType;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: DeploymentStatus,
    name: 'status',
    default: DeploymentStatus.PENDING,
  })
  status: DeploymentStatus;

  @Column({ type: 'jsonb', name: 'package', default: '{}' })
  package: {
    type: 'firmware' | 'software' | 'config' | 'script' | 'certificate';
    url: string;
    version: string;
    checksum: string;
    size_bytes: number;
    signature?: string;
  };

  @Column({ type: 'jsonb', name: 'parameters', default: '{}' })
  parameters: Record<string, unknown>;

  @Column({ type: 'int', name: 'retry_count', default: 0 })
  retryCount: number;

  @Column({ type: 'int', name: 'max_retries', default: 3 })
  maxRetries: number;

  @Column({ type: 'text', name: 'error_message', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'timestamp with time zone', name: 'started_at', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'scheduled_at', nullable: true })
  scheduledAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
