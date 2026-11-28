import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ApiVersion } from './api-version.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum HttpMethod {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  PATCH = 'PATCH',
  DELETE = 'DELETE',
  HEAD = 'HEAD',
  OPTIONS = 'OPTIONS',
  TRACE = 'TRACE',
}

export enum ParameterLocation {
  QUERY = 'query',
  HEADER = 'header',
  PATH = 'path',
  COOKIE = 'cookie',
  BODY = 'body',
}

export enum EndpointStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  DISABLED = 'disabled',
}

@Entity('api_endpoints')
@Index(['api_version_id', 'path', 'method'])
@Index(['organization_id', 'status'])
export class ApiEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'api_version_id' })
  api_version_id: string;

  @ManyToOne(() => ApiVersion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'api_version_id' })
  api_version: ApiVersion;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'path', length: 500 })
  path: string;

  @Column({ type: 'enum', enum: HttpMethod })
  method: HttpMethod;

  @Column({ name: 'summary', length: 255, nullable: true })
  summary: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'operation_id', length: 255, nullable: true })
  operation_id: string;

  @Column({ type: 'enum', enum: EndpointStatus, default: EndpointStatus.ACTIVE })
  status: EndpointStatus;

  @Column({ name: 'is_deprecated', default: false })
  is_deprecated: boolean;

  @Column({ name: 'deprecation_message', type: 'text', nullable: true })
  deprecation_message: string;

  @Column({ name: 'deprecated_since', type: 'date', nullable: true })
  deprecated_since: Date;

  @Column({ name: 'tags', type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ name: 'parameters', type: 'jsonb' })
  parameters: Array<{
    name: string;
    in: ParameterLocation;
    description?: string;
    required: boolean;
    deprecated?: boolean;
    allow_empty_value?: boolean;
    style?: string;
    explode?: boolean;
    allow_reserved?: boolean;
    schema: Record<string, any>;
    example?: any;
    examples?: Record<string, any>;
  }>;

  @Column({ name: 'request_body', type: 'jsonb', nullable: true })
  request_body: {
    description?: string;
    required: boolean;
    content: Record<string, {
      schema: Record<string, any>;
      example?: any;
      examples?: Record<string, any>;
    }>;
  };

  @Column({ name: 'responses', type: 'jsonb' })
  responses: Record<string, {
    description: string;
    headers?: Record<string, any>;
    content?: Record<string, {
      schema: Record<string, any>;
      example?: any;
      examples?: Record<string, any>;
    }>;
    links?: Record<string, any>;
  }>;

  @Column({ name: 'callbacks', type: 'jsonb', nullable: true })
  callbacks: Record<string, any>;

  @Column({ name: 'security', type: 'jsonb', nullable: true })
  security: Array<Record<string, string[]>>;

  @Column({ name: 'rate_limit', type: 'jsonb', nullable: true })
  rate_limit: {
    requests: number;
    window_ms: number;
    scope: 'global' | 'per_key' | 'per_ip' | 'per_user';
    custom_key?: string;
  };

  @Column({ name: 'timeout_ms', default: 30000 })
  timeout_ms: number;

  @Column({ name: 'cors_enabled', default: true })
  cors_enabled: boolean;

  @Column({ name: 'auth_required', default: true })
  auth_required: boolean;

  @Column({ name: 'allowed_roles', type: 'simple-array', nullable: true })
  allowed_roles: string[];

  @Column({ name: 'scopes', type: 'simple-array', nullable: true })
  scopes: string[];

  @Column({ name: 'request_validation', type: 'jsonb', nullable: true })
  request_validation: {
    enabled: boolean;
    strict: boolean;
    max_body_size?: number;
  };

  @Column({ name: 'response_transformation', type: 'jsonb', nullable: true })
  response_transformation: {
    enabled: boolean;
    template?: string;
    headers?: Record<string, string>;
  };

  @Column({ name: 'documentation', type: 'jsonb', nullable: true })
  documentation: {
    summary?: string;
    description?: string;
    external_docs?: { description: string; url: string };
    deprecated?: boolean;
  };

  @Column({ name: 'examples', type: 'jsonb', nullable: true })
  examples: Array<{
    name: string;
    summary?: string;
    description?: string;
    request?: any;
    response?: any;
  }>;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}