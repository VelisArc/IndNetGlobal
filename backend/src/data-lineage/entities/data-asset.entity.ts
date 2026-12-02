import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AssetType {
  TABLE = 'table',
  VIEW = 'view',
  FILE = 'file',
  API = 'api',
  REPORT = 'report',
  DASHBOARD = 'dashboard',
  PIPELINE = 'pipeline',
  STREAM = 'stream',
  ML_MODEL = 'ml_model',
}

export enum AssetStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum SensitivityLevel {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
}

@Entity({ name: 'dl_data_asset' })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'assetType'])
@Index(['organizationId', 'sensitivityLevel'])
@Index(['organizationId', 'name'])
export class DataAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 100, name: 'asset_type' })
  assetType: AssetType;

  @Column({ type: 'varchar', length: 500, name: 'qualified_name', unique: true })
  qualifiedName: string;

  @Column({
    type: 'enum',
    enum: AssetStatus,
    name: 'status',
    default: AssetStatus.ACTIVE,
  })
  status: AssetStatus;

  @Column({
    type: 'enum',
    enum: SensitivityLevel,
    name: 'sensitivity_level',
    default: SensitivityLevel.INTERNAL,
  })
  sensitivityLevel: SensitivityLevel;

  @Column({ type: 'varchar', length: 500, name: 'location', nullable: true })
  location: string | null;

  @Column({ type: 'jsonb', name: 'schema', default: '{}' })
  schema: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'properties', default: '{}' })
  properties: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'tags', default: '[]' })
  tags: string[];

  @Column({ type: 'jsonb', name: 'owners', default: '[]' })
  owners: Array<{ user_id: string; user_name: string; role: string }>;

  @Column({ type: 'jsonb', name: 'stewards', default: '[]' })
  stewards: Array<{ user_id: string; user_name: string; role: string }>;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'int', name: 'lineage_depth', default: 0 })
  lineageDepth: number;

  @Column({ type: 'int', name: 'downstream_count', default: 0 })
  downstreamCount: number;

  @Column({ type: 'int', name: 'upstream_count', default: 0 })
  upstreamCount: number;

  @Column({ type: 'timestamp with time zone', name: 'last_profiled_at', nullable: true })
  lastProfiledAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'last_verified_at', nullable: true })
  lastVerifiedAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
