import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ApiKeyStatus = 'active' | 'disabled' | 'expired';

@Entity('api_management_keys')
@Index('UQ_api_key_prefix', ['key_prefix'], { unique: true })
@Index('IDX_api_key_org_status', ['organization_id', 'status'])
export class ApiManagementKey {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 200 }) name: string;
  @Column({ length: 20 }) key_prefix: string;
  @Column({ length: 128 }) key_hash: string;
  @Column({ nullable: true }) key_secret_encrypted: string | null;
  @Column({ type: 'simple-json', default: '[]' }) scopes: string[];
  @Column({ type: 'simple-json', default: '[]' }) allowed_ips: string[];
  @Column({ type: 'int', default: 120 }) rate_limit_per_minute: number;
  @Column({ type: 'varchar', length: 20, default: 'active' }) status: ApiKeyStatus;
  @Column({ type: 'int', default: 0 }) total_requests: number;
  @Column({ nullable: true }) last_used_at: Date | null;
  @Column({ nullable: true }) expires_at: Date | null;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('api_versions')
@Index('UQ_api_version', ['version'], { unique: true })
@Index('IDX_api_version_org_status', ['organization_id', 'status'])
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 20 }) version: string;
  @Column('text') description: string;
  @Column({ length: 20, default: 'draft' }) status: string;
  @Column({ nullable: true }) openapi_spec: string | null;
  @Column({ type: 'simple-json', default: '{}' }) changelog: Record<string, any>;
  @Column({ default: false }) is_default: boolean;
  @Column({ nullable: true }) deprecated_at: Date | null;
  @Column({ nullable: true }) retired_at: Date | null;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('api_docs')
@Index('IDX_api_doc_org_published', ['organization_id', 'is_published'])
export class ApiDoc {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 200 }) title: string;
  @Column('text') content: string;
  @Column({ default: false }) is_published: boolean;
  @Column({ type: 'int', default: 0 }) view_count: number;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
