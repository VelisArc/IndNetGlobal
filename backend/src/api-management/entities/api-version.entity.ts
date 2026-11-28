import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { ApiDefinition } from './api-definition.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiEndpoint } from './api-endpoint.entity';

export enum VersionStatus {
  DRAFT = 'draft',
  BETA = 'beta',
  STABLE = 'stable',
  DEPRECATED = 'deprecated',
  SUNSET = 'sunset',
}

@Entity('api_versions')
@Index(['api_definition_id', 'version', 'status'])
@Index(['organization_id', 'status'])
export class ApiVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToMany(() => ApiEndpoint, (endpoint) => endpoint.api_version)
  endpoints: ApiEndpoint[];

  @Column({ name: 'api_definition_id' })
  api_definition_id: string;

  @ManyToOne(() => ApiDefinition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_definition_id' })
  api_definition: ApiDefinition;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'version', length: 20 })
  version: string;

  @Column({ name: 'release_date', type: 'date' })
  release_date: Date;

  @Column({ type: 'enum', enum: VersionStatus, default: VersionStatus.DRAFT })
  status: VersionStatus;

  @Column({ name: 'changelog', type: 'text', nullable: true })
  changelog: string;

  @Column({ name: 'breaking_changes', type: 'jsonb', nullable: true })
  breaking_changes: Array<{
    endpoint: string;
    method: string;
    change_type: 'removed' | 'modified' | 'deprecated';
    description: string;
    migration_guide?: string;
  }>;

  @Column({ name: 'new_features', type: 'jsonb', nullable: true })
  new_features: Array<{
    endpoint: string;
    method: string;
    description: string;
  }>;

  @Column({ name: 'bug_fixes', type: 'jsonb', nullable: true })
  bug_fixes: Array<{
    endpoint: string;
    method: string;
    description: string;
  }>;

  @Column({ name: 'deprecated_endpoints', type: 'jsonb', nullable: true })
  deprecated_endpoints: Array<{
    endpoint: string;
    method: string;
    sunset_date: string;
    replacement?: string;
  }>;

  @Column({ name: 'sunset_date', type: 'date', nullable: true })
  sunset_date: Date;

  @Column({ name: 'is_default', default: false })
  is_default: boolean;

  @Column({ name: 'created_by_id' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
