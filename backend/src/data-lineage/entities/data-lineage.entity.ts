import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum LineageType {
  COLUMN_LEVEL = 'column_level',
  TABLE_LEVEL = 'table_level',
  FILE_LEVEL = 'file_level',
  API_LEVEL = 'api_level',
}

export enum LineageStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BROKEN = 'broken',
  PENDING_VERIFICATION = 'pending_verification',
}

export enum TransformationType {
  COPY = 'copy',
  FILTER = 'filter',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  UNION = 'union',
  TRANSFORM = 'transform',
  SPLIT = 'split',
  CUSTOM = 'custom',
}

@Entity({ name: 'dl_data_lineage' })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'sourceAssetId'])
@Index(['organizationId', 'targetAssetId'])
@Index(['organizationId', 'lineageType'])
export class DataLineage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'source_asset_id' })
  sourceAssetId: string;

  @Column({ type: 'varchar', length: 200, name: 'source_asset_name', nullable: true })
  sourceAssetName: string | null;

  @Column({ type: 'uuid', name: 'target_asset_id' })
  targetAssetId: string;

  @Column({ type: 'varchar', length: 200, name: 'target_asset_name', nullable: true })
  targetAssetName: string | null;

  @Column({
    type: 'enum',
    enum: LineageType,
    name: 'lineage_type',
  })
  lineageType: LineageType;

  @Column({
    type: 'enum',
    enum: LineageStatus,
    name: 'status',
    default: LineageStatus.ACTIVE,
  })
  status: LineageStatus;

  @Column({ type: 'varchar', length: 200, name: 'source_column', nullable: true })
  sourceColumn: string | null;

  @Column({ type: 'varchar', length: 200, name: 'target_column', nullable: true })
  targetColumn: string | null;

  @Column({
    type: 'enum',
    enum: TransformationType,
    name: 'transformation_type',
    default: TransformationType.COPY,
  })
  transformationType: TransformationType;

  @Column({ type: 'text', name: 'transformation_logic', nullable: true })
  transformationLogic: string | null;

  @Column({ type: 'jsonb', name: 'transformation_config', default: '{}' })
  transformationConfig: Record<string, unknown>;

  @Column({ type: 'varchar', length: 500, name: 'job_id', nullable: true })
  jobId: string | null;

  @Column({ type: 'varchar', length: 500, name: 'job_name', nullable: true })
  jobName: string | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'boolean', name: 'is_automated', default: false })
  isAutomated: boolean;

  @Column({ type: 'timestamp with time zone', name: 'last_validated_at', nullable: true })
  lastValidatedAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
