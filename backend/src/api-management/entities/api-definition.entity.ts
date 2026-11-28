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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiVersion } from './api-version.entity';

export enum ApiType {
  REST = 'rest',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  WEBSOCKET = 'websocket',
  SOAP = 'soap',
  ASYNC = 'async',
}

export enum ApiStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  RETIRED = 'retired',
  ARCHIVED = 'archived',
}

export enum ApiVisibility {
  PUBLIC = 'public',
  PRIVATE = 'private',
  PARTNER = 'partner',
  INTERNAL = 'internal',
}

@Entity('api_definitions')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'name', 'api_version'], { unique: true })
@Index(['organization_id', 'visibility'])
export class ApiDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToMany(() => ApiVersion, (version) => version.api_definition)
  versions: ApiVersion[];

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ApiType, default: ApiType.REST })
  type: ApiType;

  @Column({ name: 'api_version', length: 20, default: 'v1' })
  api_version: string;

  @Column({ type: 'enum', enum: ApiStatus, default: ApiStatus.DRAFT })
  status: ApiStatus;

  @Column({ type: 'enum', enum: ApiVisibility, default: ApiVisibility.PRIVATE })
  visibility: ApiVisibility;

  @Column({ name: 'base_path', length: 500, default: '/api' })
  base_path: string;

  @Column({ name: 'contact_name', length: 255, nullable: true })
  contact_name: string;

  @Column({ name: 'contact_email', length: 255, nullable: true })
  contact_email: string;

  @Column({ name: 'contact_url', length: 500, nullable: true })
  contact_url: string;

  @Column({ name: 'license_name', length: 255, nullable: true })
  license_name: string;

  @Column({ name: 'license_url', length: 500, nullable: true })
  license_url: string;

  @Column({ name: 'terms_of_service', length: 500, nullable: true })
  terms_of_service: string;

  @Column({ name: 'servers', type: 'jsonb', nullable: true })
  servers: Array<{
    url: string;
    description?: string;
    variables?: Record<string, any>;
  }>;

  @Column({ name: 'security_schemes', type: 'jsonb', nullable: true })
  security_schemes: Record<string, {
    type: 'apiKey' | 'http' | 'oauth2' | 'openIdConnect';
    description?: string;
    name?: string;
    in?: 'query' | 'header' | 'cookie';
    scheme?: string;
    bearerFormat?: string;
    flows?: Record<string, any>;
  }>;

  @Column({ name: 'global_parameters', type: 'jsonb', nullable: true })
  global_parameters: Array<{
    name: string;
    in: 'query' | 'header' | 'path' | 'cookie';
    description?: string;
    required: boolean;
    schema: Record<string, any>;
    example?: any;
  }>;

  @Column({ name: 'tags', type: 'jsonb', nullable: true })
  tags: Array<{
    name: string;
    description?: string;
    external_docs?: { description?: string; url: string };
  }>;

  @Column({ name: 'external_docs', type: 'jsonb', nullable: true })
  external_docs: { description?: string; url: string };

  @Column({ name: 'deprecated_at', nullable: true })
  deprecated_at: Date;

  @Column({ name: 'retired_at', nullable: true })
  retired_at: Date;

  @Column({ name: 'owner_id' })
  owner_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
