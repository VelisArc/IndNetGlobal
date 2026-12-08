import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ClusterType {
  KUBERNETES = 'kubernetes',
  SLURM = 'slurm',
  RAY = 'ray',
  DATABRICKS = 'databricks',
  VERTEX_AI = 'vertex_ai',
  SAGEMAKER = 'sagemaker',
  AZURE_ML = 'azure_ml',
  CUSTOM = 'custom',
}

@Entity('training_clusters')
@Index(['name', 'organizationId'], { unique: true })
@Index(['type', 'status'])
export class TrainingCluster {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({
    type: 'enum',
    enum: ClusterType,
  })
  type: ClusterType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'inactive' | 'maintenance' | 'decommissioned';

  @Column({ type: 'jsonb' })
  config: {
    // Kubernetes
    kubeconfig?: string;
    namespace?: string;
    serviceAccount?: string;
    // Slurm
    slurmConfig?: {
      partition: string;
      account?: string;
      qos?: string;
      constraint?: string;
    };
    // Ray
    rayConfig?: {
      headIp: string;
      headPort: number;
      redisPassword?: string;
    };
    // Cloud
    cloudConfig?: {
      projectId: string;
      region: string;
      zone?: string;
      credentials?: Record<string, string>;
    };
  };

  @Column({ type: 'jsonb' })
  nodePools: Array<{
    name: string;
    instanceType: string;
    gpuType?: string;
    gpuCount: number;
    cpuCount: number;
    memoryGb: number;
    storageGb: number;
    minNodes: number;
    maxNodes: number;
    labels?: Record<string, string>;
    taints?: Array<{ key: string; value: string; effect: string }>;
    spotEnabled: boolean;
    spotMaxPrice?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  networking: {
    vpcId?: string;
    subnetIds?: string[];
    securityGroupIds?: string[];
    placementGroup?: string;
    efaEnabled: boolean;
    efaSupported: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  storage: {
    sharedFileSystem?: {
      type: 'EFS' | 'NFS' | 'CEPH' | 'LUSTRE' | 'GPFS' | 'CUSTOM';
      mountPath: string;
      config: Record<string, any>;
    };
    objectStore?: {
      type: 'S3' | 'GCS' | 'AZURE_BLOB' | 'MINIO' | 'CUSTOM';
      bucket: string;
      prefix: string;
      config: Record<string, any>;
    };
    localStorage?: {
      type: 'NVME' | 'SSD' | 'HDD' | 'RAMDISK';
      path: string;
      sizeGb: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  monitoring: {
    prometheusEndpoint?: string;
    grafanaEndpoint?: string;
    alertingEnabled: boolean;
    alertChannels?: Array<{ type: string; config: any }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  costManagement: {
    budgetPerMonth?: number;
    currency: string;
    costAllocationTags?: Record<string, string>;
    autoShutdownIdleMinutes?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  currentUsage: {
    activeNodes: number;
    totalNodes: number;
    gpuUtilization: number;
    cpuUtilization: number;
    memoryUtilization: number;
    storageUtilization: number;
    estimatedCostPerHour: number;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}