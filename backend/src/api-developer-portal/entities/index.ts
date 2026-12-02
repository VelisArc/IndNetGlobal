import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ApiSpecStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum ApiEndpointStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  DISABLED = 'disabled',
}

export enum ApiKeyStatus {
  ACTIVE = 'active',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
  SUSPENDED = 'suspended',
}

export enum ConsoleSessionStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  CLOSED = 'closed',
}

@Entity('api_specifications')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'specId'])
@Index(['specId'])
export class ApiSpecification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  @Index()
  specId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text', nullable: true })
  version: string;

  @Column({ type: 'enum', enum: ApiSpecStatus, default: ApiSpecStatus.DRAFT })
  @Index()
  status: ApiSpecStatus;

  @Column({ type: 'jsonb', nullable: true })
  openApiSpec: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  specUrl: string;

  @Column({ type: 'text', nullable: true })
  specFormat: string;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  totalEndpoints: number;

  @Column({ type: 'int', default: 0 })
  totalOperations: number;

  @Column({ nullable: true })
  publishedAt: Date;

  @Column({ nullable: true })
  deprecatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  updatedById: string;

  @OneToMany(() => ApiEndpoint, (e) => e.specification)
  endpoints: ApiEndpoint[];
}

@Entity('api_endpoints')
@Index(['organizationId', 'status'])
@Index(['specificationId'])
@Index(['endpointId'])
@Index(['path', 'method'])
export class ApiEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  specificationId: string;

  @ManyToOne(() => ApiSpecification)
  @JoinColumn({ name: 'specificationId' })
  specification: ApiSpecification;

  @Column()
  @Index()
  endpointId: string;

  @Column()
  path: string;

  @Column()
  method: string;

  @Column()
  summary: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ApiEndpointStatus, default: ApiEndpointStatus.ACTIVE })
  @Index()
  status: ApiEndpointStatus;

  @Column({ type: 'jsonb', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  requestBody: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  responses: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  security: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  codeSamples: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  deprecationNotice: string;

  @Column({ nullable: true })
  deprecatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('api_developer_keys')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'developerEmail'])
@Index(['keyId'])
@Index(['apiKeyHash'])
export class ApiDeveloperKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  createdById: string;

  @Column()
  @Index()
  keyId: string;

  @Column()
  @Index()
  apiKeyHash: string;

  @Column()
  apiKeyPrefix: string;

  @Column()
  developerName: string;

  @Column()
  developerEmail: string;

  @Column({ type: 'text', nullable: true })
  developerOrganization: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ApiKeyStatus, default: ApiKeyStatus.ACTIVE })
  @Index()
  status: ApiKeyStatus;

  @Column({ type: 'jsonb', nullable: true })
  scopes: string[];

  @Column({ type: 'jsonb', nullable: true })
  rateLimit: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  allowedEndpoints: string[];

  @Column({ type: 'text', nullable: true })
  expiresAt: string;

  @Column({ type: 'int', default: 0 })
  totalRequests: number;

  @Column({ nullable: true })
  lastUsedAt: Date;

  @Column({ nullable: true })
  revokedAt: Date;

  @Column({ nullable: true })
  revokedReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('api_console_sessions')
@Index(['organizationId', 'status'])
@Index(['developerKeyId'])
@Index(['sessionId'])
@Index(['createdAt'])
export class ApiConsoleSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  developerKeyId: string;

  @Column()
  @Index()
  sessionId: string;

  @Column()
  sessionName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ConsoleSessionStatus, default: ConsoleSessionStatus.ACTIVE })
  @Index()
  status: ConsoleSessionStatus;

  @Column({ type: 'jsonb', nullable: true })
  environment: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  requestHistory: Record<string, any>[];

  @Column({ type: 'int', default: 0 })
  totalRequests: number;

  @Column({ nullable: true })
  lastActivityAt: Date;

  @Column({ nullable: true })
  expiredAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
