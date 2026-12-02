import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CloudProviderType {
  AWS = 'aws',
  AZURE = 'azure',
  GCP = 'gcp',
  AWS_COMPATIBLE = 'aws_compatible',
  ON_PREMISE = 'on_premise',
  HYBRID = 'hybrid',
}

@Entity('cloud_providers')
@Index(['organization_id'])
@Index(['provider_type', 'status'])
export class CloudProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'enum', enum: CloudProviderType })
  provider_type: CloudProviderType;

  @Column()
  name: string;

  @Column()
  account_id: string;

  @Column({ type: 'jsonb' })
  credentials: {
    access_key_id?: string;
    secret_access_key?: string;
    session_token?: string;
    tenant_id?: string;
    client_secret?: string;
    project_id?: string;
    private_key?: string;
    client_email?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  region_config: {
    default_region: string;
    available_regions: string[];
    preferred_region: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  networking: {
    vpc_id?: string;
    subnet_ids?: string[];
    security_groups?: string[];
    private_endpoint?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  compute_config: {
    instance_types?: string[];
    spot_instance_enabled?: boolean;
    max_instances?: number;
    zone_distribution?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  storage_config: {
    bucket_names?: string[];
    storage_classes?: string[];
    replication_enabled?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  labels: Record<string, string>;

  @Column({ type: 'enum', enum: ['active', 'inactive', 'error', 'maintenance'] })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  last_health_check: Date;

  @Column({ type: 'jsonb', nullable: true })
  health_status: {
    connectivity: boolean;
    api_response_time_ms: number;
    last_error?: string;
  };

  @Column({ default: 0 })
  cost_savings_percent: number;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    serverless?: boolean;
    containers?: boolean;
    ml_services?: boolean;
    aI_services?: boolean;
    edge_computing?: boolean;
    gpu?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  constraints: {
    compliance_regions?: string[];
    data_residency?: boolean;
    encryption_at_rest?: boolean;
    encryption_in_transit?: boolean;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}