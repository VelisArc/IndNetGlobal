import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { IotDevice } from './iot-device.entity';

export enum IotGatewayType {
  EDGE = 'edge',
  CLOUD = 'cloud',
  HYBRID = 'hybrid',
  MOBILE = 'mobile',
  FIXED = 'fixed',
  VEHICLE = 'vehicle',
  DRONE = 'drone',
}

export enum IotGatewayStatus {
  PROVISIONED = 'provisioned',
  ONLINE = 'online',
  OFFLINE = 'offline',
  MAINTENANCE = 'maintenance',
  UPDATING = 'updating',
  ERROR = 'error',
  DECOMMISSIONED = 'decommissioned',
}

@Entity('iot_gateways')
@Index(['organization_id', 'status'])
@Index(['gateway_type', 'status'])
@Index(['gateway_id', 'organization_id'], { unique: true })
export class IotGateway {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  gateway_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: IotGatewayType })
  @Index()
  gateway_type: IotGatewayType;

  @Column({ type: 'simple-enum', enum: IotGatewayStatus, default: IotGatewayStatus.PROVISIONED })
  @Index()
  status: IotGatewayStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  location_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  location_name: string;

  @Column({ type: 'simple-json', nullable: true })
  coordinates: {
    lat: number;
    lng: number;
    alt?: number;
    accuracy_m?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  hardware: {
    manufacturer?: string;
    model?: string;
    serial_number?: string;
    cpu?: string;
    memory_gb?: number;
    storage_gb?: number;
    architecture?: string;
    interfaces?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  software: {
    os?: string;
    os_version?: string;
    runtime?: string;
    runtime_version?: string;
    edge_platform?: string;
    edge_version?: string;
    containers?: Array<{
      name: string;
      image: string;
      version: string;
      status: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  network: {
    primary_interface?: string;
    ip_address?: string;
    subnet_mask?: string;
    gateway_ip?: string;
    dns_servers?: string[];
    vpn_enabled?: boolean;
    vpn_endpoint?: string;
    firewall_rules?: string[];
    bandwidth_mbps?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  connectivity: {
    type?: 'ethernet' | 'wifi' | 'cellular' | 'satellite' | 'fiber';
    provider?: string;
    plan?: string;
    signal_strength?: number;
    data_usage_gb?: number;
    data_limit_gb?: number;
    roaming_enabled?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  protocols: {
    mqtt?: { enabled: boolean; port: number; tls: boolean };
    coap?: { enabled: boolean; port: number; dtls: boolean };
    http?: { enabled: boolean; port: number; tls: boolean };
    modbus?: { enabled: boolean; port: number };
    opc_ua?: { enabled: boolean; port: number; security_policy: string };
    bacnet?: { enabled: boolean; port: number };
    custom?: Array<{ name: string; port: number; protocol: string }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  security: {
    device_certificate?: string;
    certificate_expires_at?: string;
    ca_certificate?: string;
    allowed_device_certificates?: string[];
    authentication_required?: boolean;
    encryption_required?: boolean;
    firewall_enabled?: boolean;
    intrusion_detection?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  monitoring: {
    cpu_percent?: number;
    memory_percent?: number;
    disk_percent?: number;
    temperature_c?: number;
    uptime_seconds?: number;
    last_heartbeat?: string;
    health_check_interval_seconds?: number;
  };

  @Column({ type: 'int', default: 0 })
  connected_devices: number;

  @Column({ type: 'int', default: 0 })
  max_devices: number;

  @Column({ type: 'bigint', default: 0 })
  messages_processed: number;

  @Column({ type: 'bigint', default: 0 })
  bytes_processed: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  uptime_percent: number;

  @Column({ type: Date, nullable: true })
  last_seen_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => IotDevice, (device) => device.gateway)
  devices: IotDevice[];
}