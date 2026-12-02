import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { DataAsset } from './data-asset.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum LineageType {
  TRANSFORM = 'transform',
  COPY = 'copy',
  AGGREGATE = 'aggregate',
  JOIN = 'join',
  FILTER = 'filter',
  DERIVE = 'derive',
  LOAD = 'load',
  EXTRACT = 'extract',
  CUSTOM = 'custom',
}

export enum LineageStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
}

@Entity('data_lineage')
@Index(['sourceAssetId', 'targetAssetId'], { unique: true })
@Index(['organizationId', 'status'])
export class DataLineage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  sourceAssetId: string;

  @ManyToOne(() => DataAsset, (a) => a.outboundLineage, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'source_asset_id' })
  sourceAsset: DataAsset;

  @Column({ type: 'uuid' })
  targetAssetId: string;

  @ManyToOne(() => DataAsset, (a) => a.inboundLineage, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_asset_id' })
  targetAsset: DataAsset;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: LineageType, default: LineageType.TRANSFORM })
  type: LineageType;

  @Column({ type: 'simple-enum', enum: LineageStatus, default: LineageStatus.ACTIVE })
  status: LineageStatus;

  @Column({ type: 'simple-json', default: '{}' })
  transformation: {
    description: string;
    logic: string;
    query: string | null;
    language: 'sql' | 'python' | 'spark' | 'javascript' | 'custom';
    codeUrl: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  columnMapping: Array<{
    sourceColumn: string;
    targetColumn: string;
    transform: string | null;
    confidence: number;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  process: {
    id: string | null;
    name: string | null;
    type: string | null;
    schedule: string | null;
    owner: string | null;
    lastRunAt: string | null;
    lastRunStatus: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}