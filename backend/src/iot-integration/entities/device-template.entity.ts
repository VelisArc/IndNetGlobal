import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { DeviceEntity } from './device.entity';
import { DeviceType } from './device.enums';

export interface DeviceTemplateCapabilities {
  sensors?: Array<{
    name: string;
    type: string;
    unit: string;
    range?: { min: number; max: number };
    accuracy?: number;
    samplingRate?: number;
  }>;
  actuators?: Array<{
    name: string;
    type: string;
    commandSchema: Record<string, any>;
    feedbackSchema?: Record<string, any>;
  }>;
  connectivity?: {
    protocols: string[];
    maxBandwidth?: number;
    latency?: number;
  };
  compute?: {
    cpu?: string;
    memory?: string;
    storage?: string;
    gpu?: boolean;
    edgeRuntime?: string[];
  };
  power?: {
    source: 'battery' | 'mains' | 'solar' | 'poe' | 'energy_harvesting';
    consumption?: number;
    batteryLife?: number;
  };
  environment?: {
    operatingTemperature?: { min: number; max: number };
    humidity?: { min: number; max: number };
    ipRating?: string;
    certifications?: string[];
  };
}

export interface DeviceTemplateConfiguration {
  defaultSamplingRate?: number;
  defaultReportingInterval?: number;
  supportedProtocols?: string[];
  configurationSchema?: Record<string, any>;
  defaultConfiguration?: Record<string, any>;
  otaUpdateSupported?: boolean;
  provisioningMethod?: 'manual' | 'qr_code' | 'nfc' | 'ble' | 'zero_touch' | 'bulk';
}

@Entity('iot_device_templates')
@Index(['organizationId', 'type'])
@Index(['manufacturer', 'model'])
@Index(['isPublic'])
export class DeviceTemplateEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', nullable: true })
  organizationId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  manufacturer: string;

  @Column()
  model: string;

  @Column({ nullable: true })
  version: string;

  @Column({ type: 'enum', enum: DeviceType })
  type: DeviceType;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: DeviceTemplateCapabilities;

  @Column({ type: 'jsonb', nullable: true })
  configuration: DeviceTemplateConfiguration;

  @Column({ name: 'firmware_versions', type: 'jsonb', nullable: true })
  firmwareVersions: Array<{
    version: string;
    releaseDate: string;
    changelog: string;
    downloadUrl: string;
    checksum: string;
    requiredVersion?: string;
  }>;

  @Column({ name: 'documentation_url', nullable: true })
  documentationUrl: string;

  @Column({ name: 'support_url', nullable: true })
  supportUrl: string;

  @Column({ name: 'is_public', default: false })
  isPublic: boolean;

  @Column({ name: 'is_deprecated', default: false })
  isDeprecated: boolean;

  @Column({ name: 'deprecated_at', type: 'timestamptz', nullable: true })
  deprecatedAt: Date;

  @Column({ name: 'replacement_template_id', nullable: true })
  replacementTemplateId: string;

  @Column({ name: 'created_by' })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => DeviceEntity, (device) => device.template)
  devices: DeviceEntity[];
}
