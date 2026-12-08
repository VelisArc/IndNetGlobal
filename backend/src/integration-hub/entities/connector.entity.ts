import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ConnectorInstanceEntity } from './connector-instance.entity';
import { DataMappingEntity } from './data-mapping.entity';
import { TransformationEntity } from './transformation.entity';

export enum ConnectorCategory {
  ERP = 'erp',
  CRM = 'crm',
  WMS = 'wms',
  TMS = 'tms',
  ECOMMERCE = 'ecommerce',
  MARKETPLACE = 'marketplace',
  PAYMENT = 'payment',
  SHIPPING = 'shipping',
  COMMUNICATION = 'communication',
  ANALYTICS = 'analytics',
  DATABASE = 'database',
  FILE_STORAGE = 'file_storage',
  MESSAGING = 'messaging',
  IDENTITY = 'identity',
  MONITORING = 'monitoring',
  CUSTOM = 'custom',
}

export enum ConnectorType {
  REST_API = 'rest_api',
  GRAPHQL = 'graphql',
  SOAP = 'soap',
  GRPC = 'grpc',
  DATABASE = 'database',
  FILE_BASED = 'file_based',
  MESSAGE_QUEUE = 'message_queue',
  EVENT_STREAM = 'event_stream',
  WEBHOOK = 'webhook',
  SDK = 'sdk',
  CUSTOM = 'custom',
}

export enum AuthType {
  NONE = 'none',
  API_KEY = 'api_key',
  BASIC_AUTH = 'basic_auth',
  BEARER_TOKEN = 'bearer_token',
  OAUTH2 = 'oauth2',
  OAUTH1 = 'oauth1',
  JWT = 'jwt',
  CERTIFICATE = 'certificate',
  AWS_SIGV4 = 'aws_sigv4',
  CUSTOM = 'custom',
}

@Entity('integration_connectors')
@Index(['organizationId', 'category'])
@Index(['organizationId', 'type'])
@Index(['organizationId', 'isSystem'])
export class ConnectorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50, nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column({
    type: 'enum',
    enum: ConnectorCategory,
    default: ConnectorCategory.CUSTOM,
  })
  category: ConnectorCategory;

  @Column({
    type: 'enum',
    enum: ConnectorType,
    default: ConnectorType.REST_API,
  })
  connectorType: ConnectorType;

  @Column({ type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  logo: {
    url: string;
    altText: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  documentation: {
    url: string;
    version: string;
    lastUpdated: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  baseConfiguration: {
    baseUrl: string;
    apiVersion: string;
    timeoutMs: number;
    retryPolicy: {
      maxRetries: number;
      backoffMs: number;
      retryableStatusCodes: number[];
    };
    rateLimiting: {
      requestsPerSecond: number;
      burstLimit: number;
      windowMs: number;
    };
    pagination: {
      type: 'offset' | 'cursor' | 'page' | 'link_header';
      pageParam: string;
      limitParam: string;
      maxPageSize: number;
    };
    headers: Record<string, string>;
    queryParams: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  authConfiguration: {
    type: AuthType;
    fields: Array<{
      name: string;
      label: string;
      type: 'string' | 'password' | 'select' | 'multiselect' | 'boolean' | 'json';
      required: boolean;
      description: string;
      defaultValue?: any;
      options?: Array<{ value: string; label: string }>;
      validation?: {
        pattern?: string;
        minLength?: number;
        maxLength?: number;
      };
    }>;
    tokenUrl?: string;
    authorizationUrl?: string;
    scopes?: string[];
    pkce?: boolean;
    refreshTokenSupport?: boolean;
    customAuthFlow?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    triggers: Array<{
      id: string;
      name: string;
      description: string;
      eventType: string;
      webhookSupported: boolean;
      pollingSupported: boolean;
      pollingIntervalMs: number;
      filterFields: string[];
    }>;
    actions: Array<{
      id: string;
      name: string;
      description: string;
      method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      path: string;
      requestSchema: Record<string, any>;
      responseSchema: Record<string, any>;
      idempotent: boolean;
      bulkSupported: boolean;
    }>;
    queries: Array<{
      id: string;
      name: string;
      description: string;
      query: string;
      parameters: Array<{ name: string; type: string; required: boolean }>;
      responseSchema: Record<string, any>;
    }>;
    streaming: {
      supported: boolean;
      protocols: Array<'websocket' | 'sse' | 'grpc' | 'mqtt'>;
      eventTypes: string[];
    };
    batch: {
      supported: boolean;
      maxBatchSize: number;
      operations: Array<'create' | 'update' | 'delete' | 'upsert'>;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  dataModel: {
    entities: Array<{
      name: string;
      displayName: string;
      description: string;
      fields: Array<{
        name: string;
        displayName: string;
        type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'object' | 'array' | 'reference';
        required: boolean;
        primaryKey: boolean;
        searchable: boolean;
        filterable: boolean;
        sortable: boolean;
        description: string;
        referenceEntity?: string;
        referenceField?: string;
        enumValues?: string[];
      }>;
      relationships: Array<{
        type: 'one_to_one' | 'one_to_many' | 'many_to_one' | 'many_to_many';
        targetEntity: string;
        sourceField: string;
        targetField: string;
      }>;
    }>;
    enums: Record<string, string[]>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    version: string;
    vendor: string;
    productName: string;
    productVersion: string;
    supportedRegions: string[];
    compliance: string[];
    pricingModel: 'free' | 'freemium' | 'subscription' | 'usage' | 'custom';
    pricingUrl: string;
    supportUrl: string;
    statusPageUrl: string;
    changelogUrl: string;
    deprecated: boolean;
    deprecationDate: Date | null;
    replacementConnectorId: string | null;
  };

  @Column({ type: 'jsonb', nullable: true })
  testing: {
    testConnection: {
      method: 'GET' | 'POST';
      path: string;
      expectedStatus: number;
      expectedResponse: Record<string, any>;
    };
    sampleData: Record<string, any>;
    testCases: Array<{
      name: string;
      description: string;
      setup: Record<string, any>;
      action: string;
      expectedResult: Record<string, any>;
    }>;
  };

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => ConnectorInstanceEntity, instance => instance.connector)
  instances: ConnectorInstanceEntity[];

  @OneToMany(() => DataMappingEntity, mapping => mapping.connector)
  mappings: DataMappingEntity[];

  @OneToMany(() => TransformationEntity, transformation => transformation.connector)
  transformations: TransformationEntity[];
}