import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export interface FieldSpec {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  nullable?: boolean;
  format?: string;
  default?: unknown;
  deprecated?: boolean;
  /** Allowed values, when the schema declares an enum. */
  enum?: unknown[];
}

@Entity('data_contract_versions')
@Index('IDX_contract_version_org', ['organization_id', 'contract_id', 'version'])
export class DataContractVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  contract_id: string;

  /** Semantic version, e.g. "1.4.0". */
  @Column({ length: 24 })
  version: string;

  /** Full schema definition in the contract's schema_format. */
  @Column({ type: 'simple-json', default: '{}' })
  schema_definition: Record<string, unknown>;

  /** Flattened field specs, used for compatibility checks. */
  @Column({ type: 'simple-json', default: '[]' })
  fields: FieldSpec[];

  /** What changed in this version, for the changelog. */
  @Column({ type: 'simple-json', default: '[]' })
  breaking_changes: Record<string, unknown>[];

  @Column({ type: 'simple-json', default: '[]' })
  changelog: string[];

  @Column({ length: 120, nullable: true })
  published_by: string;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @CreateDateColumn()
  created_at: Date;
}