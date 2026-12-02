import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DataQualityRule } from './data-quality-rule.entity';
import { DataLineage } from './data-lineage.entity';

export enum DataAssetType {
  TABLE = 'table',
  VIEW = 'view',
  MATERIALIZED_VIEW = 'materialized_view',
  FILE = 'file',
  API = 'api',
  STREAM = 'stream',
  MODEL = 'model',
  REPORT = 'report',
  DASHBOARD = 'dashboard',
  DOCUMENT = 'document',
  DATASET = 'dataset',
  EXTERNAL = 'external',
}

export enum DataClassification {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
  PII = 'pii',
  PHI = 'phi',
  PCI = 'pci',
  SECRET = 'secret',
}

export enum DataAssetStatus {
  DISCOVERED = 'discovered',
  CATALOGUED = 'catalogued',
  CERTIFIED = 'certified',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('data_assets')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'classification'])
@Index(['fqn'], { unique: true })
export class DataAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 512, unique: true })
  fqn: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: DataAssetType, default: DataAssetType.TABLE })
  type: DataAssetType;

  @Column({ type: 'simple-enum', enum: DataClassification, default: DataClassification.INTERNAL })
  classification: DataClassification;

  @Column({ type: 'simple-enum', enum: DataAssetStatus, default: DataAssetStatus.DISCOVERED })
  status: DataAssetStatus;

  @Column({ length: 100, nullable: true })
  domain: string;

  @Column({ length: 100, nullable: true })
  subdomain: string;

  @Column({ type: 'simple-json', default: '{}' })
  location: {
    source: string;
    connectionId: string | null;
    database: string | null;
    schema: string | null;
    table: string | null;
    path: string | null;
    region: string | null;
    account: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  schema: {
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
      primaryKey: boolean;
      classification: DataClassification;
      pii: boolean;
      description: string | null;
      tags: string[];
    }>;
    primaryKeys: string[];
    foreignKeys: Array<{ column: string; referencedAsset: string; referencedColumn: string }>;
    indexes: Array<{ name: string; columns: string[]; unique: boolean }>;
    partitions: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  statistics: {
    rowCount: number | null;
    sizeBytes: number | null;
    columnCount: number;
    nullRate: number | null;
    freshnessMinutes: number | null;
    lastAnalyzedAt: string | null;
    growthRate: number | null;
    qualityScore: number | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  ownership: {
    ownerId: string | null;
    stewardId: string | null;
    dataGovernanceTeam: string | null;
    businessOwner: string | null;
    technicalOwner: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  governance: {
    certified: boolean;
    certifiedAt: string | null;
    certifiedBy: string | null;
    certificationExpiry: string | null;
    retentionDays: number | null;
    retentionPolicy: string | null;
    legalHold: boolean;
    allowedPurposes: string[];
    prohibitedPurposes: string[];
    geographicRestrictions: string[];
    crossBorderTransfer: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  access: {
    visibility: 'public' | 'internal' | 'restricted';
    allowedRoles: string[];
    allowedTeams: string[];
    allowedUsers: string[];
    deniedRoles: string[];
    requireApproval: boolean;
    approvalWorkflow: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  quality: {
    score: number;
    dimensions: {
      completeness: number;
      accuracy: number;
      consistency: number;
      timeliness: number;
      validity: number;
      uniqueness: number;
    };
    issues: Array<{ severity: string; rule: string; message: string; detectedAt: string }>;
    lastCheckedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    viewCount: number;
    queryCount: number;
    uniqueUsers: number;
    lastAccessedAt: string | null;
    topQueries: Array<{ query: string; count: number }>;
    popularityScore: number;
    costAttribution: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  glossaryTerms: Array<{ term: string; definition: string; link: string }>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @OneToMany(() => DataQualityRule, (r) => r.asset)
  qualityRules: DataQualityRule[];

  @OneToMany(() => DataLineage, (l) => l.sourceAsset)
  outboundLineage: DataLineage[];

  @OneToMany(() => DataLineage, (l) => l.targetAsset)
  inboundLineage: DataLineage[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}