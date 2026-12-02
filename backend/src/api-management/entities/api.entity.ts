import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export type ApiKeyStatus = 'active' | 'revoked' | 'expired';
export type ApiVersionStatus = 'draft' | 'published' | 'deprecated' | 'retired';

@Entity('api_management_keys')
@Index(['organization_id', 'status'])
@Index(['key_prefix'], { unique: true })
export class ApiManagementKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200, nullable: false })
  name: string;

  @Column({ type: 'varchar', length: 20, nullable: false })
  key_prefix: string;

  @Column({ type: 'varchar', length: 128, nullable: false })
  key_hash: string;

  @Column({ type: 'text', nullable: true })
  key_secret_encrypted: string | null;

  @Column({ type: 'simple-json', nullable: true, default: '[]' })
  scopes: string[];

  @Column({ type: 'simple-json', nullable: true, default: '[]' })
  allowed_ips: string[];

  @Column({ type: 'integer', nullable: false, default: 0 })
  rate_limit_per_minute: number;

  @Column({ type: 'varchar', length: 20, nullable: false, default: 'active' })
  status: ApiKeyStatus;

  @Column({ type: 'integer', nullable: false, default: 0 })
  total_requests: number;

  @Column({ type: Date, nullable: true })
  last_used_at: Date | null;

  @Column({ type: Date, nullable: true })
  expires_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_versions')
@Index(['organization_id', 'status'])
@Index(['version'], { unique: true })
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'varchar', length: 20, nullable: false })
  version: string;

  @Column({ type: 'text', nullable: false })
  description: string;

  @Column({ type: 'varchar', length: 20, nullable: false, default: 'draft' })
  status: ApiVersionStatus;

  @Column({ type: 'text', nullable: true })
  openapi_spec: string | null;

  @Column({ type: 'simple-json', nullable: true, default: '{}' })
  changelog: Record<string, any>;

  @Column({ type: 'boolean', nullable: false, default: false })
  is_default: boolean;

  @Column({ type: Date, nullable: true })
  deprecated_at: Date | null;

  @Column({ type: Date, nullable: true })
  retired_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('api_docs')
@Index(['organization_id', 'is_published'])
export class ApiDoc {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  organization_id: string;

  @Column({ type: 'varchar', length: 200, nullable: false })
  title: string;

  @Column({ type: 'text', nullable: false })
  content: string;

  @Column({ type: 'boolean', nullable: false, default: false })
  is_published: boolean;

  @Column({ type: 'integer', nullable: false, default: 0 })
  view_count: number;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
