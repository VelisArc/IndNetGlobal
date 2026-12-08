import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CONTRACT_STATUS = ['draft', 'published', 'deprecated', 'archived'] as const;
export type ContractStatus = (typeof CONTRACT_STATUS)[number];

export const COMPATIBILITY_MODE = ['none', 'backward', 'forward', 'full'] as const;
export type CompatibilityMode = (typeof COMPATIBILITY_MODE)[number];

export const SCHEMA_FORMAT = ['json_schema', 'avro', 'protobuf'] as const;
export type SchemaFormat = (typeof SCHEMA_FORMAT)[number];

@Entity('data_contracts')
@Index('IDX_data_contract_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_data_contract_org_domain', ['organization_id', 'domain'])
export class DataContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 160 })
  name: string;

  /** Business domain the dataset belongs to, e.g. "orders" or "suppliers". */
  @Column({ length: 80 })
  domain: string;

  /** Producing team — the team accountable for the contract. */
  @Column({ length: 120 })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 20, default: 'draft' })
  status: ContractStatus;

  /** Highest version currently in effect, e.g. "1.4.0". */
  @Column({ length: 24, default: '0.0.0' })
  current_version: string;

  @Column({ length: 16, default: 'json_schema' })
  schema_format: SchemaFormat;

  @Column({ length: 16, default: 'backward' })
  compatibility_mode: CompatibilityMode;

  /** Field the dataset is partitioned by; used for freshness evaluation. */
  @Column({ length: 120, nullable: true })
  partition_key: string;

  /** Freshness SLA in minutes; a violation is raised when data is staler. */
  @Column({ type: 'int', nullable: true })
  freshness_sla_minutes: number;

  /** Volume SLA in rows per day, for downstream capacity planning. */
  @Column({ type: 'int', nullable: true })
  volume_sla_rows_per_day: number;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ length: 120, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}