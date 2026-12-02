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

export enum ConnectorCategory {
  ERP = 'erp',
  CRM = 'crm',
  ACCOUNTING = 'accounting',
  ECOMMERCE = 'ecommerce',
  MARKETING = 'marketing',
  SUPPORT = 'support',
  COMMUNICATION = 'communication',
  STORAGE = 'storage',
  DATABASE = 'database',
  ANALYTICS = 'analytics',
  AI_ML = 'ai_ml',
  DEVOPS = 'devops',
  MONITORING = 'monitoring',
  SECURITY = 'security',
  HR = 'hr',
  PAYROLL = 'payroll',
  PAYMENTS = 'payments',
  SHIPPING = 'shipping',
  LOGISTICS = 'logistics',
  IOT = 'iot',
  EDI = 'edi',
  CUSTOM = 'custom',
}

export enum ConnectorStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
  REJECTED = 'rejected',
}

export enum ConnectorVisibility {
  PRIVATE = 'private',
  ORGANIZATION = 'organization',
  PUBLIC = 'public',
  MARKETPLACE = 'marketplace',
}

export enum AuthenticationType {
  NONE = 'none',
  API_KEY = 'api_key',
  BEARER_TOKEN = 'bearer_token',
  BASIC_AUTH = 'basic_auth',
  OAUTH2 = 'oauth2',
  OAUTH1 = 'oauth1',
  JWT = 'jwt',
  CUSTOM = 'custom',
  MUTUAL_TLS = 'mutual_tls',
  AWS_SIGV4 = 'aws_sigv4',
  GCP_OAUTH = 'gcp_oauth',
  AZURE_AD = 'azure_ad',
}

export enum TriggerType {
  POLLING = 'polling',
  WEBHOOK = 'webhook',
  SCHEDULED = 'scheduled',
  MANUAL = 'manual',
  EVENT_DRIVEN = 'event_driven',
  STREAMING = 'streaming',
  CDC = 'cdc',
}

export enum ActionType {
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  SEARCH = 'search',
  EXECUTE = 'execute',
  UPLOAD = 'upload',
  DOWNLOAD = 'download',
  TRANSFORM = 'transform',
  AGGREGATE = 'aggregate',
  CUSTOM = 'custom',
}

@Entity('integration_connectors')
@Index('IDX_integration_connectors_org_category', ['organizationId', 'category'])
@Index('IDX_integration_connectors_category_status', ['category', 'status'])
@Index('IDX_integration_connectors_visibility', ['visibility'])
@Index('IDX_integration_connectors_publisher', ['publisherId'])
@Index('IDX_integration_connectors_popularity', ['installCount', 'rating'])
export class IntegrationConnector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'publisher_id', type: 'uuid', nullable: true })
  publisherId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'publisher_id' })
  publisher: User;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', default: '[]' })
  subcategories: string[];

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({
    type: 'simple-enum',
    enum: ConnectorStatus,
    default: ConnectorStatus.DRAFT,
  })
  status: ConnectorStatus;

  @Column({
    type: 'simple-enum',
    enum: ConnectorVisibility,
    default: ConnectorVisibility.PRIVATE,
  })
  visibility: ConnectorVisibility;

  @Column({ type: 'simple-json', default: '{}' })
  branding: {
    logoUrl: string;
    iconUrl: string;
    bannerUrl: string;
    primaryColor: string;
    secondaryColor: string;
    screenshots: string[];
    videoUrl: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  authentication: {
    type: AuthenticationType;
    config: Record<string, any>;
    fields: Array<{
      key: string;
      label: string;
      type: 'string' | 'password' | 'select' | 'multiselect' | 'file' | 'json';
      required: boolean;
      description: string;
      defaultValue: any;
      options: Array<{ value: any; label: string }>;
      validation: Record<string, any>;
      sensitive: boolean;
      placeholder: string | null;
    }>;
    oauth2: {
      authorizationUrl: string;
      tokenUrl: string;
      refreshUrl: string | null;
      scopes: string[];
      pkce: boolean;
      stateParameter: boolean;
      customParameters: Record<string, string>;
    } | null;
    testConnection: {
      endpoint: string;
      method: string;
      expectedStatus: number;
      successIndicator: string | null;
    } | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  baseConfig: {
    baseUrl: string;
    apiVersion: string;
    timeoutMs: number;
    retryPolicy: {
      maxRetries: number;
      backoffMs: number;
      backoffMultiplier: number;
      retryableStatusCodes: number[];
      retryableErrors: string[];
    };
    rateLimiting: {
      requestsPerSecond: number;
      requestsPerMinute: number;
      requestsPerHour: number;
      requestsPerDay: number;
      burstAllowance: number;
      headers: {
        limitHeader: string;
        remainingHeader: string;
        resetHeader: string;
      };
    };
    pagination: {
      type: 'offset' | 'cursor' | 'page' | 'link_header' | 'none';
      limitParam: string;
      offsetParam: string;
      cursorParam: string;
      pageParam: string;
      maxLimit: number;
      defaultLimit: number;
    };
    headers: Record<string, string>;
    compression: boolean;
    followRedirects: boolean;
    maxRedirects: number;
  };

  @Column({ type: 'simple-json', default: '[]' })
  triggers: Array<{
    id: string;
    name: string;
    description: string;
    type: TriggerType;
    category: string;
    config: Record<string, any>;
    inputSchema: Record<string, any>;
    outputSchema: Record<string, any>;
    sampleOutput: Record<string, any>;
    webhookConfig: {
      path: string;
      secretHeader: string;
      verificationMethod: 'hmac_sha256' | 'hmac_sha1' | 'signature' | 'custom';
      verificationFn: string | null;
      events: string[];
      filters: Record<string, any>;
      retryPolicy: Record<string, any>;
    } | null;
    pollingConfig: {
      intervalMs: number;
      cursorField: string | null;
      sinceField: string | null;
      orderField: string | null;
      orderDirection: 'asc' | 'desc';
      maxRecordsPerPoll: number;
      deduplicationField: string | null;
    } | null;
    streamingConfig: {
      protocol: 'websocket' | 'sse' | 'grpc' | 'mqtt' | 'amqp';
      endpoint: string;
      subscriptionMessage: Record<string, any>;
      heartbeatIntervalMs: number;
      reconnectPolicy: Record<string, any>;
    } | null;
    cdcConfig: {
      sourceType: 'database' | 'log' | 'api';
      tables: string[];
      operationTypes: string[];
      checkpointField: string;
    } | null;
    requiredPermissions: string[];
    documentation: string;
    examples: Array<{
      name: string;
      config: Record<string, any>;
      output: Record<string, any>;
    }>;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  actions: Array<{
    id: string;
    name: string;
    description: string;
    type: ActionType;
    category: string;
    config: Record<string, any>;
    inputSchema: Record<string, any>;
    outputSchema: Record<string, any>;
    sampleInput: Record<string, any>;
    sampleOutput: Record<string, any>;
    endpoint: {
      path: string;
      method: string;
      pathParameters: Array<{
        name: string;
        required: boolean;
        schema: Record<string, any>;
      }>;
      queryParameters: Array<{
        name: string;
        required: boolean;
        schema: Record<string, any>;
      }>;
      requestBody: Record<string, any> | null;
      responseMapping: Record<string, any>;
      errorMapping: Record<string, any>;
    };
    batchConfig: {
      supported: boolean;
      maxBatchSize: number;
      batchEndpoint: string | null;
      batchMethod: string | null;
    };
    idempotency: {
      supported: boolean;
      keyField: string | null;
      headerName: string | null;
    };
    requiredPermissions: string[];
    documentation: string;
    examples: Array<{
      name: string;
      input: Record<string, any>;
      output: Record<string, any>;
    }>;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  objects: Array<{
    id: string;
    name: string;
    label: string;
    description: string;
    icon: string;
    fields: Array<{
      name: string;
      label: string;
      type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'object' | 'array' | 'reference' | 'picklist' | 'multipicklist' | 'encrypted' | 'formula';
      required: boolean;
      searchable: boolean;
      filterable: boolean;
      sortable: boolean;
      creatable: boolean;
      updatable: boolean;
      defaultValue: any;
      validation: Record<string, any>;
      referenceTo: string | null;
      picklistValues: Array<{ value: string; label: string }>;
      description: string;
    }>;
    relationships: Array<{
      name: string;
      type: 'lookup' | 'master_detail' | 'many_to_many';
      referencedObject: string;
      fieldName: string;
      cascadeDelete: boolean;
    }>;
    supportedOperations: string[];
    listView: {
      defaultFields: string[];
      maxResults: number;
      defaultSort: { field: string; direction: 'asc' | 'desc' };
    };
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  dataMapping: {
    transformations: Array<{
      id: string;
      name: string;
      type: 'field_mapping' | 'script' | 'lookup' | 'conditional' | 'aggregate' | 'custom';
      config: Record<string, any>;
      inputSchema: Record<string, any>;
      outputSchema: Record<string, any>;
    }>;
    defaultMappings: Record<string, Record<string, string>>;
    customFields: Record<string, any>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  errorHandling: {
    errorCodes: Array<{
      code: string;
      message: string;
      retryable: boolean;
      userMessage: string;
      resolution: string;
    }>;
    deadLetterQueue: {
      enabled: boolean;
      maxRetries: number;
      retentionDays: number;
      notificationWebhook: string | null;
    };
    circuitBreaker: {
      enabled: boolean;
      failureThreshold: number;
      timeoutMs: number;
      halfOpenRequests: number;
    };
    fallback: {
      enabled: boolean;
      staticResponse: Record<string, any> | null;
      alternativeAction: string | null;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    metrics: Array<{
      name: string;
      type: 'counter' | 'gauge' | 'histogram' | 'summary';
      description: string;
      labels: string[];
    }>;
    healthChecks: Array<{
      name: string;
      endpoint: string;
      method: string;
      expectedStatus: number;
      timeoutMs: number;
      intervalMs: number;
    }>;
    alerts: Array<{
      name: string;
      condition: string;
      severity: 'info' | 'warning' | 'critical';
      notificationChannels: string[];
    }>;
    logging: {
      level: 'debug' | 'info' | 'warn' | 'error';
      includeRequestBody: boolean;
      includeResponseBody: boolean;
      maskSensitiveFields: string[];
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      releasedAt: string;
      breakingChanges: boolean;
      migrationGuide: string | null;
      minPlatformVersion: string;
      deprecated: boolean;
      sunsetDate: string | null;
    }>;
    autoUpdate: boolean;
    updateChannel: 'stable' | 'beta' | 'alpha';
    ltsVersions: string[];
  };

  @Column({ type: 'simple-json', default: '[]' })
  dependencies: Array<{
    connectorId: string;
    version: string;
    required: boolean;
    reason: string;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  marketplace: {
    price: number;
    currency: string;
    pricingModel: 'free' | 'one_time' | 'subscription' | 'usage_based' | 'tiered' | 'freemium';
    tiers: Array<{
      name: string;
      price: number;
      period: 'month' | 'year' | 'one_time';
      features: string[];
      limits: Record<string, number>;
      popular: boolean;
    }>;
    trialDays: number;
    license: string;
    supportLevel: 'community' | 'standard' | 'premium' | 'enterprise';
    sla: {
      responseTimeHours: number;
      uptimePercent: number;
      supportChannels: string[];
      escalationPath: string[];
    };
    categories: string[];
    featured: boolean;
    verified: boolean;
    certified: boolean;
    publisher: {
      name: string;
      email: string;
      website: string;
      verified: boolean;
      certified: boolean;
      supportEmail: string;
      supportPhone: string;
      supportUrl: string;
    };
    requirements: {
      minPlatformVersion: string;
      requiredModules: string[];
      requiredPermissions: string[];
      externalServices: Array<{
        name: string;
        url: string;
        description: string;
      }>;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  documentation: {
    readme: string;
    gettingStarted: string;
    authentication: string;
    configuration: string;
    triggers: Record<string, string>;
    actions: Record<string, string>;
    objects: Record<string, string>;
    troubleshooting: string;
    faq: Array<{ question: string; answer: string }>;
    changelog: string;
    migrationGuides: Record<string, string>;
    sdkExamples: Record<string, string>;
    videoTutorials: Array<{ title: string; url: string; duration: string }>;
  };

  @Column({ type: 'int', default: 0, name: 'install_count' })
  installCount: number;

  @Column({ type: 'int', default: 0, name: 'active_install_count' })
  activeInstallCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @Column({ type: 'int', default: 0, name: 'download_count' })
  downloadCount: number;

  @Column({ type: 'int', default: 0, name: 'view_count' })
  viewCount: number;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'published_at' })
  publishedAt: Date;

  @Column({ type: Date, nullable: true, name: 'last_updated_at' })
  lastUpdatedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => IntegrationConnectorReview, (review) => review.connector)
  reviews: IntegrationConnectorReview[];

  @OneToMany(() => IntegrationConnectorInstallation, (installation) => installation.connector)
  installations: IntegrationConnectorInstallation[];

  @OneToMany(() => IntegrationConnectorVersion, (version) => version.connector)
  versions: IntegrationConnectorVersion[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('integration_connector_versions')
@Index('IDX_integration_connector_versions_connector', ['connectorId'])
@Index('IDX_integration_connector_versions_version', ['version'])
export class IntegrationConnectorVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'connector_id', type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => IntegrationConnector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connector_id' })
  connector: IntegrationConnector;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ type: 'boolean', default: false })
  breakingChanges: boolean;

  @Column({ type: 'text', nullable: true })
  migrationGuide: string;

  @Column({ length: 100, name: 'min_platform_version' })
  minPlatformVersion: string;

  @Column({ type: 'boolean', default: false })
  deprecated: boolean;

  @Column({ type: Date, nullable: true, name: 'sunset_date' })
  sunsetDate: Date;

  @Column({ type: 'simple-json', default: '{}' })
  artifacts: {
    packageUrl: string;
    checksum: string;
    sizeBytes: number;
    signature: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'released_at' })
  releasedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('integration_connector_reviews')
@Index('IDX_integration_connector_reviews_connector', ['connectorId'])
@Index('IDX_integration_connector_reviews_user', ['userId'])
export class IntegrationConnectorReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'connector_id', type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => IntegrationConnector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connector_id' })
  connector: IntegrationConnector;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'int' })
  rating: number;

  @Column({ type: 'text', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', default: '{}' })
  ratings: {
    easeOfSetup: number;
    documentation: number;
    reliability: number;
    performance: number;
    support: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  useCase: {
    industry: string;
    companySize: string;
    useCase: string;
    volume: string;
  };

  @Column({ type: 'boolean', default: true, name: 'verified_install' })
  verifiedInstall: boolean;

  @Column({ type: 'boolean', default: false, name: 'helpful' })
  helpful: boolean;

  @Column({ type: 'int', default: 0, name: 'helpful_count' })
  helpfulCount: number;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('integration_connector_installations')
@Index('IDX_integration_connector_inst_connector', ['connectorId'])
@Index('IDX_integration_connector_inst_org', ['organizationId'])
@Index('IDX_integration_connector_inst_connection', ['connectionId'])
export class IntegrationConnectorInstallation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'connector_id', type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => IntegrationConnector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connector_id' })
  connector: IntegrationConnector;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'installed_by_id', type: 'uuid' })
  installedById: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'installed_by_id' })
  installedBy: User;

  @Column({ name: 'connection_id', type: 'uuid', nullable: true })
  connectionId: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  credentials: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  customMappings: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  enabledFeatures: {
    triggers: string[];
    actions: string[];
    objects: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  limits: {
    maxExecutionsPerMonth: number;
    maxConcurrentExecutions: number;
    maxDataVolumeMb: number;
    customLimits: Record<string, number>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  status: {
    state: 'pending' | 'installing' | 'installed' | 'configuring' | 'active' | 'paused' | 'error' | 'uninstalled';
    progress: number;
    error: string | null;
    lastSyncAt: string | null;
    lastErrorAt: string | null;
    health: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  };

  @Column({ type: 'simple-json', default: '{}' })
  subscription: {
    tier: string | null;
    status: 'trial' | 'active' | 'past_due' | 'cancelled' | 'expired';
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    paymentMethodId: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  usage: {
    executionsThisMonth: number;
    dataVolumeMb: number;
    avgLatencyMs: number;
    errorRate: number;
    lastExecutionAt: string | null;
    topTriggers: Array<{ triggerId: string; count: number }>;
    topActions: Array<{ actionId: string; count: number }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'uninstalled_at' })
  uninstalledAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('integration_flows')
@Index('IDX_integration_flows_org', ['organizationId'])
@Index('IDX_integration_flows_status', ['status'])
@Index('IDX_integration_flows_template', ['templateId'])
export class IntegrationFlow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({
    type: 'simple-enum',
    enum: ['draft', 'active', 'paused', 'error', 'archived'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  definition: {
    nodes: Array<{
      id: string;
      type: 'trigger' | 'action' | 'transform' | 'filter' | 'router' | 'aggregator' | 'custom';
      connectorId: string | null;
      triggerId: string | null;
      actionId: string | null;
      name: string;
      config: Record<string, any>;
      position: { x: number; y: number };
      inputMapping: Record<string, any>;
      outputMapping: Record<string, any>;
      errorHandling: {
        continueOnError: boolean;
        retryPolicy: Record<string, any>;
        fallbackAction: string | null;
        deadLetterQueue: boolean;
      };
    }>;
    edges: Array<{
      id: string;
      source: string;
      target: string;
      sourcePort: string;
      targetPort: string;
      condition: Record<string, any> | null;
      label: string;
    }>;
    variables: Record<string, {
      type: string;
      default: any;
      description: string;
      encrypted: boolean;
    }>;
    settings: {
      concurrency: number;
      timeoutMs: number;
      retryPolicy: Record<string, any>;
      errorNotification: {
        enabled: boolean;
        channels: string[];
        template: string | null;
      };
      logging: {
        level: string;
        includePayloads: boolean;
        retentionDays: number;
      };
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  ui: {
    canvas: {
      viewport: { x: number; y: number; zoom: number };
      grid: { enabled: boolean; size: number };
      theme: string;
    };
    groups: Array<{
      id: string;
      name: string;
      color: string;
      nodes: string[];
      collapsed: boolean;
    }>;
    annotations: Array<{
      id: string;
      text: string;
      position: { x: number; y: number };
      color: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  versioning: {
    currentVersion: string;
    versions: Array<{
      version: string;
      changelog: string;
      createdAt: string;
      createdBy: string;
      isActive: boolean;
      definitionSnapshot: Record<string, any>;
    }>;
    autoDeploy: boolean;
    deploymentStrategy: 'blue_green' | 'rolling' | 'canary' | 'recreate';
  };

  @Column({ type: 'simple-json', default: '{}' })
  scheduling: {
    enabled: boolean;
    cron: string | null;
    timezone: string;
    startDate: string | null;
    endDate: string | null;
    maxRuns: number | null;
    catchUp: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: {
    enabled: boolean;
    metrics: Array<{
      name: string;
      query: string;
      alertThreshold: number | null;
      alertCondition: 'gt' | 'lt' | 'eq';
    }>;
    alerts: Array<{
      name: string;
      condition: string;
      severity: string;
      channels: string[];
      cooldownMs: number;
    }>;
    dashboards: string[];
  };

  @Column({ type: 'int', default: 0, name: 'execution_count' })
  executionCount: number;

  @Column({ type: 'int', default: 0, name: 'success_count' })
  successCount: number;

  @Column({ type: 'int', default: 0, name: 'error_count' })
  errorCount: number;

  @Column({ type: 'int', default: 0, name: 'avg_execution_time_ms' })
  avgExecutionTimeMs: number;

  @Column({ type: Date, nullable: true, name: 'last_executed_at' })
  lastExecutedAt: Date;

  @Column({ type: Date, nullable: true, name: 'last_success_at' })
  lastSuccessAt: Date;

  @Column({ type: Date, nullable: true, name: 'last_error_at' })
  lastErrorAt: Date;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => IntegrationFlowExecution, (execution) => execution.flow)
  executions: IntegrationFlowExecution[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('integration_flow_executions')
@Index('IDX_integration_flow_executions_flow', ['flowId'])
@Index('IDX_integration_flow_executions_org_status', ['organizationId', 'status'])
@Index('IDX_integration_flow_executions_created', ['createdAt'])
export class IntegrationFlowExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'flow_id', type: 'uuid' })
  flowId: string;

  @ManyToOne(() => IntegrationFlow, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flow_id' })
  flow: IntegrationFlow;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-json', default: '{}' })
  trigger: {
    type: string;
    payload: Record<string, any>;
    headers: Record<string, string>;
    timestamp: string;
  };

  @Column({
    type: 'simple-enum',
    enum: ['pending', 'running', 'completed', 'failed', 'cancelled', 'waiting'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  input: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  output: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  nodeExecutions: Array<{
    nodeId: string;
    nodeName: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'waiting';
    input: Record<string, any>;
    output: Record<string, any>;
    error: string | null;
    startedAt: string;
    completedAt: string | null;
    durationMs: number;
    retryCount: number;
    logs: Array<{
      level: string;
      message: string;
      timestamp: string;
      data: Record<string, any>;
    }>;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  variables: Record<string, any>;

  @Column({ type: 'int', default: 0, name: 'total_nodes' })
  totalNodes: number;

  @Column({ type: 'int', default: 0, name: 'completed_nodes' })
  completedNodes: number;

  @Column({ type: 'int', default: 0, name: 'failed_nodes' })
  failedNodes: number;

  @Column({ type: 'int', default: 0, name: 'execution_time_ms' })
  executionTimeMs: number;

  @Column({ type: 'decimal', precision: 12, scale: 6, default: 0, name: 'cost_usd' })
  costUsd: number;

  @Column({ type: 'simple-json', default: '{}', name: 'error_details' })
  errorDetails: {
    message: string | null;
    stack: string | null;
    nodeId: string | null;
    nodeName: string | null;
    recoverable: boolean;
    retryCount: number;
  };

  @Column({ type: Date, nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: Date, nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: Date, nullable: true, name: 'queued_at' })
  queuedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('integration_marketplace_templates')
@Index('IDX_integration_marketplace_templates_category', ['category'])
@Index('IDX_integration_marketplace_templates_status', ['status'])
@Index('IDX_integration_marketplace_templates_featured', ['featured'])
export class IntegrationMarketplaceTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid', nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ length: 100 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '[]' })
  connectors: Array<{
    connectorId: string;
    name: string;
    version: string;
    required: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  flowTemplate: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  parameters: Array<{
    key: string;
    label: string;
    type: string;
    description: string;
    required: boolean;
    defaultValue: any;
    options: Array<{ value: any; label: string }>;
    validation: Record<string, any>;
  }>;

  @Column({ type: 'simple-json', default: '[]' })
  useCases: Array<{
    name: string;
    description: string;
    industry: string;
    complexity: string;
    estimatedSetupTimeMinutes: number;
    prerequisites: string[];
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  marketplace: {
    price: number;
    currency: string;
    pricingModel: string;
    trialDays: number;
    featured: boolean;
    verified: boolean;
    publisher: {
      name: string;
      verified: boolean;
    };
  };

  @Column({ type: 'int', default: 0, name: 'install_count' })
  installCount: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0, name: 'rating' })
  rating: number;

  @Column({ type: 'int', default: 0, name: 'review_count' })
  reviewCount: number;

  @Column({
    type: 'simple-enum',
    enum: ['draft', 'published', 'deprecated', 'archived'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'simple-json', default: '{}', name: 'metadata' })
  metadata: Record<string, any>;

  @Column({ type: Date, nullable: true, name: 'published_at' })
  publishedAt: Date;

  @Column({ type: Date, nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}