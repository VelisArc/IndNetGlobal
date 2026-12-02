import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ImpactType {
  SCHEMA_CHANGE = 'schema_change',
  DATA_QUALITY = 'data_quality',
  PIPELINE_FAILURE = 'pipeline_failure',
  DEPRECATION = 'deprecation',
  MIGRATION = 'migration',
  SECURITY_INCIDENT = 'security_incident',
}

export enum ImpactSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ImpactStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  MITIGATED = 'mitigated',
  RESOLVED = 'resolved',
  ACCEPTED = 'accepted',
}

@Entity({ name: 'dl_data_impact' })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'sourceAssetId'])
@Index(['organizationId', 'createdAt'])
export class DataImpact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'title' })
  title: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: ImpactType,
    name: 'impact_type',
  })
  impactType: ImpactType;

  @Column({
    type: 'enum',
    enum: ImpactSeverity,
    name: 'severity',
  })
  severity: ImpactSeverity;

  @Column({
    type: 'enum',
    enum: ImpactStatus,
    name: 'status',
    default: ImpactStatus.OPEN,
  })
  status: ImpactStatus;

  @Column({ type: 'uuid', name: 'source_asset_id' })
  sourceAssetId: string;

  @Column({ type: 'varchar', length: 200, name: 'source_asset_name', nullable: true })
  sourceAssetName: string | null;

  @Column({ type: 'jsonb', name: 'downstream_assets', default: '[]' })
  downstreamAssets: Array<{
    asset_id: string;
    asset_name: string;
    impact_level: 'direct' | 'indirect';
  }>;

  @Column({ type: 'int', name: 'affected_assets_count', default: 0 })
  affectedAssetsCount: number;

  @Column({ type: 'jsonb', name: 'affected_pipelines', default: '[]' })
  affectedPipelines: string[];

  @Column({ type: 'jsonb', name: 'affected_reports', default: '[]' })
  affectedReports: string[];

  @Column({ type: 'text', name: 'mitigation_plan', nullable: true })
  mitigationPlan: string | null;

  @Column({ type: 'text', name: 'resolution_notes', nullable: true })
  resolutionNotes: string | null;

  @Column({ type: 'uuid', name: 'assigned_to', nullable: true })
  assignedTo: string | null;

  @Column({ type: 'varchar', length: 200, name: 'assigned_to_name', nullable: true })
  assignedToName: string | null;

  @Column({ type: 'timestamp with time zone', name: 'detected_at' })
  detectedAt: Date;

  @Column({ type: 'timestamp with time zone', name: 'resolved_at', nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
