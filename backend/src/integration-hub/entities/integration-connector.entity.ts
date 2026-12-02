import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ConnectorType {
  ERP_SAP = 'erp_sap',
  ERP_ORACLE = 'erp_oracle',
  ERP_MICROSOFT_DYNAMICS = 'erp_microsoft_dynamics',
  ERP_NETSUITE = 'erp_netsuite',
  ERP_INFOR = 'erp_infor',
  ERP_EPICOR = 'erp_epicor',
  ERP_SAGE = 'erp_sage',
  ERP_CUSTOM = 'erp_custom',
  CRM_SALESFORCE = 'crm_salesforce',
  CRM_HUBSPOT = 'crm_hubspot',
  CRM_MICROSOFT_DYNAMICS = 'crm_microsoft_dynamics',
  CRM_PIPEDRIVE = 'crm_pipedrive',
  CRM_ZOHO = 'crm_zoho',
  CRM_FRESHWORKS = 'crm_freshworks',
  CRM_CUSTOM = 'crm_custom',
  WMS_MANHATTAN = 'wms_manhattan',
  WMS_BLUE_YONDER = 'wms_blue_yonder',
  WMS_HIGHJUMP = 'wms_highjump',
  WMS_DEPOSCO = 'wms_deposco',
  WMS_CUSTOM = 'wms_custom',
  TMS_PROJECT44 = 'tms_project44',
  TMS_FOURKITES = 'tms_fourkites',
  TMS_DESCARTES = 'tms_descartes',
  TMS_CUSTOM = 'tms_custom',
  ECOMMERCE_SHOPIFY = 'ecommerce_shopify',
  ECOMMERCE_MAGENTO = 'ecommerce_magento',
  ECOMMERCE_WOOCOMMERCE = 'ecommerce_woocommerce',
  ECOMMERCE_BIGCOMMERCE = 'ecommerce_bigcommerce',
  ECOMMERCE_CUSTOM = 'ecommerce_custom',
  MARKETPLACE_AMAZON = 'marketplace_amazon',
  MARKETPLACE_EBAY = 'marketplace_ebay',
  MARKETPLACE_WALMART = 'marketplace_walmart',
  MARKETPLACE_CUSTOM = 'marketplace_custom',
  PAYMENT_STRIPE = 'payment_stripe',
  PAYMENT_PAYPAL = 'payment_paypal',
  PAYMENT_ADYEN = 'payment_adyen',
  PAYMENT_RAZORPAY = 'payment_razorpay',
  PAYMENT_CUSTOM = 'payment_custom',
  SHIPPING_FEDEX = 'shipping_fedex',
  SHIPPING_UPS = 'shipping_ups',
  SHIPPING_DHL = 'shipping_dhl',
  SHIPPING_USPS = 'shipping_usps',
  SHIPPING_CUSTOM = 'shipping_custom',
  CUSTOM_REST = 'custom_rest',
  CUSTOM_GRAPHQL = 'custom_graphql',
  CUSTOM_SOAP = 'custom_soap',
  CUSTOM_EDI = 'custom_edi',
  CUSTOM_FTP = 'custom_ftp',
  CUSTOM_SFTP = 'custom_sftp',
  CUSTOM_KAFKA = 'custom_kafka',
  CUSTOM_WEBHOOK = 'custom_webhook',
}

export enum ConnectorCategory {
  ERP = 'erp',
  CRM = 'crm',
  WMS = 'wms',
  TMS = 'tms',
  ECOMMERCE = 'ecommerce',
  MARKETPLACE = 'marketplace',
  PAYMENT = 'payment',
  SHIPPING = 'shipping',
  CUSTOM = 'custom',
}

export enum AuthType {
  NONE = 'none',
  BASIC = 'basic',
  BEARER_TOKEN = 'bearer_token',
  API_KEY = 'api_key',
  OAUTH2 = 'oauth2',
  OAUTH2_CLIENT_CREDENTIALS = 'oauth2_client_credentials',
  OAUTH2_AUTHORIZATION_CODE = 'oauth2_authorization_code',
  AWS_IAM = 'aws_iam',
  GCP_SERVICE_ACCOUNT = 'gcp_service_account',
  AZURE_MANAGED_IDENTITY = 'azure_managed_identity',
  CERTIFICATE = 'certificate',
  HMAC = 'hmac',
  JWT = 'jwt',
  CUSTOM = 'custom',
}

export enum ConnectorStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
  TESTING = 'testing',
}

export enum SyncDirection {
  INBOUND = 'inbound',
  OUTBOUND = 'outbound',
  BIDIRECTIONAL = 'bidirectional',
}

export enum SyncTrigger {
  MANUAL = 'manual',
  SCHEDULED = 'scheduled',
  EVENT_DRIVEN = 'event_driven',
  WEBHOOK = 'webhook',
  POLLING = 'polling',
  CHANGE_DATA_CAPTURE = 'change_data_capture',
}

@Entity('integration_connectors')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'created_by'])
export class IntegrationConnector {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ConnectorType })
  type: ConnectorType;

  @Column({ type: 'simple-enum', enum: ConnectorCategory })
  category: ConnectorCategory;

  @Column({ type: 'simple-enum', enum: ConnectorStatus, default: ConnectorStatus.DRAFT })
  status: ConnectorStatus;

  @Column({ type: 'simple-json', default: '{}' })
  config: ConnectorConfig;

  @Column({ type: 'simple-json', default: '{}' })
  auth: ConnectorAuth;

  @Column({ type: 'simple-json', default: '{}' })
  endpoints: ConnectorEndpoint[];

  @Column({ type: 'simple-json', default: '{}' })
  fieldMappings: FieldMapping[];

  @Column({ type: 'simple-json', default: '{}' })
  transformationRules: TransformationRule[];

  @Column({ type: 'simple-json', default: '{}' })
  syncConfig: SyncConfig;

  @Column({ type: 'simple-json', default: '{}' })
  rateLimiting: RateLimitingConfig;

  @Column({ type: 'simple-json', default: '{}' })
  errorHandling: ErrorHandlingConfig;

  @Column({ type: 'simple-json', default: '{}' })
  monitoring: MonitoringConfig;

  @Column({ type: 'simple-json', default: '{}' })
  webhooks: WebhookConfig[];

  @Column({ type: 'simple-json', default: '{}' })
  testResults: ConnectorTestResult;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ type: 'simple-json', default: '{}' })
  tags: string[];

  @Column({ type: 'int', default: 0 })
  sync_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: Date, nullable: true })
  last_sync_at: Date;

  @Column({ type: Date, nullable: true })
  last_success_at: Date;

  @Column({ type: Date, nullable: true })
  last_error_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  last_error: ConnectorError;

  @Column({ type: 'simple-json', default: '{}' })
  metrics: ConnectorMetrics;

  @Column({ type: 'simple-json', default: '{}' })
  permissions: {
    view: string[];
    edit: string[];
    execute: string[];
    configure: string[];
    admin: string[];
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  syncLogs?: IntegrationSyncLog[];
}

export interface ConnectorConfig {
  baseUrl: string;
  version?: string;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
  followRedirects: boolean;
  validateSsl: boolean;
  customHeaders: Record<string, string>;
  proxyUrl?: string;
  connectionPool: {
    maxConnections: number;
    maxIdleConnections: number;
    connectionTimeout: number;
    idleTimeout: number;
  };
  pagination: {
    type: 'offset' | 'cursor' | 'page' | 'keyset' | 'link_header';
    defaultPageSize: number;
    maxPageSize: number;
    cursorField?: string;
    offsetParam?: string;
    limitParam?: string;
    pageParam?: string;
  };
  batchProcessing: {
    enabled: boolean;
    batchSize: number;
    maxParallelBatches: number;
  };
  compression: {
    enabled: boolean;
    algorithms: ('gzip' | 'deflate' | 'br')[];
  };
  customConfig: Record<string, any>;
}

export interface ConnectorAuth {
  type: AuthType;
  config: {
    username?: string;
    password?: string;
    token?: string;
    apiKey?: string;
    apiKeyHeader?: string;
    apiKeyPrefix?: string;
    oauth2?: OAuth2Config;
    awsIam?: AWSIAMConfig;
    gcpServiceAccount?: GCPServiceAccountConfig;
    azureManagedIdentity?: AzureManagedIdentityConfig;
    certificate?: CertificateConfig;
    hmac?: HMACConfig;
    jwt?: JWTConfig;
    custom?: Record<string, any>;
  };
  credentialId?: string;
  isEncrypted: boolean;
  expiresAt?: Date;
  refreshConfig?: TokenRefreshConfig;
}

export interface OAuth2Config {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  scope: string[];
  redirectUri?: string;
  grantType: 'authorization_code' | 'client_credentials' | 'password' | 'refresh_token';
  pkceEnabled: boolean;
  customParams?: Record<string, string>;
}

export interface AWSIAMConfig {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  service: string;
  roleArn?: string;
  sessionDuration?: number;
}

export interface GCPServiceAccountConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  scopes: string[];
}

export interface AzureManagedIdentityConfig {
  clientId?: string;
  resource: string;
  tenantId?: string;
}

export interface CertificateConfig {
  cert: string;
  key: string;
  passphrase?: string;
  ca?: string;
}

export interface HMACConfig {
  algorithm: 'sha256' | 'sha512';
  secret: string;
  headerName: string;
  includeTimestamp: boolean;
  timestampHeader?: string;
}

export interface JWTConfig {
  algorithm: 'RS256' | 'HS256' | 'ES256';
  privateKey?: string;
  publicKey?: string;
  secret?: string;
  issuer: string;
  audience: string;
  expiresIn: string;
  customClaims?: Record<string, any>;
}

export interface TokenRefreshConfig {
  enabled: boolean;
  refreshUrl?: string;
  refreshTokenField?: string;
  accessTokenField?: string;
  expiresInField?: string;
  bufferMinutes: number;
  customRefreshLogic?: string;
}

export interface ConnectorEndpoint {
  id: string;
  name: string;
  path: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
  description?: string;
  parameters: EndpointParameter[];
  requestBody?: RequestBodyConfig;
  response: ResponseConfig;
  authentication: boolean;
  rateLimit?: EndpointRateLimit;
  caching?: EndpointCaching;
  transformations?: EndpointTransformation[];
  isActive: boolean;
  tags: string[];
}

export interface EndpointParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  format?: string;
  enum?: string[];
  default?: any;
  description?: string;
  example?: any;
}

export interface RequestBodyConfig {
  contentType: 'application/json' | 'application/xml' | 'application/x-www-form-urlencoded' | 'multipart/form-data' | 'text/plain' | 'custom';
  schema?: any;
  example?: any;
  required: boolean;
}

export interface ResponseConfig {
  contentType: string;
  schema?: any;
  successCodes: number[];
  errorCodes: number[];
  pagination?: ResponsePagination;
}

export interface ResponsePagination {
  type: 'offset' | 'cursor' | 'page' | 'keyset' | 'link_header';
  totalField?: string;
  dataField: string;
  nextPageField?: string;
  cursorField?: string;
}

export interface EndpointRateLimit {
  requestsPerSecond?: number;
  requestsPerMinute?: number;
  requestsPerHour?: number;
  concurrentRequests?: number;
  burstAllowance?: number;
}

export interface EndpointCaching {
  enabled: boolean;
  ttl: number;
  varyBy: ('query' | 'header' | 'user')[];
  maxSize: number;
}

export interface EndpointTransformation {
  id: string;
  type: 'request' | 'response';
  phase: 'before_auth' | 'after_auth' | 'before_send' | 'after_receive' | 'before_transform' | 'after_transform';
  config: Record<string, any>;
}

export interface FieldMapping {
  id: string;
  name: string;
  sourceSystem: string;
  targetSystem: string;
  direction: SyncDirection;
  mappings: FieldMappingRule[];
  filters: MappingFilter[];
  transformations: MappingTransformation[];
  conflictResolution: ConflictResolutionStrategy;
  isActive: boolean;
  lastSyncedAt?: Date;
}

export interface FieldMappingRule {
  id: string;
  sourceField: string;
  targetField: string;
  sourceType: string;
  targetType: string;
  transformation?: string;
  defaultValue?: any;
  isRequired: boolean;
  isPrimaryKey: boolean;
  validation?: ValidationRule;
}

export interface ValidationRule {
  type: 'required' | 'format' | 'range' | 'enum' | 'custom';
  config: Record<string, any>;
  errorMessage?: string;
}

export interface MappingFilter {
  field: string;
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'like' | 'ilike' | 'between' | 'is_null' | 'is_not_null';
  value: any;
  logic?: 'and' | 'or';
}

export interface MappingTransformation {
  id: string;
  type: 'map' | 'filter' | 'aggregate' | 'calculate' | 'lookup' | 'split' | 'merge' | 'format' | 'custom';
  config: Record<string, any>;
  order: number;
}

export interface ConflictResolutionStrategy {
  type: 'source_wins' | 'target_wins' | 'latest_wins' | 'merge' | 'manual' | 'custom';
  config?: Record<string, any>;
  customLogic?: string;
}

export interface TransformationRule {
  id: string;
  name: string;
  type: 'javascript' | 'python' | 'sql' | 'xslt' | 'jsonata' | 'custom';
  code: string;
  inputSchema?: any;
  outputSchema?: any;
  parameters: TransformationParameter[];
  isActive: boolean;
  description?: string;
  tags: string[];
}

export interface TransformationParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  required: boolean;
  defaultValue?: any;
  description?: string;
}

export interface SyncConfig {
  direction: SyncDirection;
  trigger: SyncTrigger;
  schedule?: SyncSchedule;
  pollingInterval?: number;
  webhookUrl?: string;
  webhookSecret?: string;
  changeDataCapture?: CDCConfig;
  batchSize: number;
  maxRetries: number;
  retryDelay: number;
  timeout: number;
  concurrency: number;
  idempotency: IdempotencyConfig;
  ordering: OrderingConfig;
  deduplication: DeduplicationConfig;
}

export interface SyncSchedule {
  frequency: 'minutely' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'cron';
  cronExpression?: string;
  timezone: string;
  startDate?: Date;
  endDate?: Date;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  hour?: number;
  minute?: number;
}

export interface CDCConfig {
  enabled: boolean;
  method: 'triggers' | 'log_based' | 'timestamp' | 'version' | 'custom';
  timestampField?: string;
  versionField?: string;
  deleteField?: string;
  customQuery?: string;
}

export interface IdempotencyConfig {
  enabled: boolean;
  keyFields: string[];
  ttl: number;
  storage: 'memory' | 'redis' | 'database';
}

export interface OrderingConfig {
  enabled: boolean;
  orderField: string;
  orderDirection: 'asc' | 'desc';
  allowOutOfOrder: boolean;
  maxOutOfOrderWindow: number;
}

export interface DeduplicationConfig {
  enabled: boolean;
  keyFields: string[];
  strategy: 'first' | 'last' | 'merge' | 'custom';
  customLogic?: string;
}

export interface RateLimitingConfig {
  global: {
    requestsPerSecond: number;
    requestsPerMinute: number;
    requestsPerHour: number;
    requestsPerDay: number;
    burstAllowance: number;
  };
  perEndpoint: Record<string, EndpointRateLimit>;
  perUser: {
    requestsPerSecond: number;
    requestsPerMinute: number;
  };
  perIp: {
    requestsPerSecond: number;
    requestsPerMinute: number;
  };
  adaptive: {
    enabled: boolean;
    backoffMultiplier: number;
    maxBackoff: number;
    recoveryTime: number;
  };
}

export interface ErrorHandlingConfig {
  retry: {
    maxAttempts: number;
    baseDelay: number;
    maxDelay: number;
    backoffMultiplier: number;
    retryableStatusCodes: number[];
    retryableErrors: string[];
  };
  circuitBreaker: {
    enabled: boolean;
    failureThreshold: number;
    successThreshold: number;
    timeout: number;
    halfOpenRequests: number;
  };
  deadLetterQueue: {
    enabled: boolean;
    maxSize: number;
    retentionDays: number;
    retryable: boolean;
  };
  fallback: {
    enabled: boolean;
    strategy: 'cache' | 'static' | 'empty' | 'custom';
    staticResponse?: any;
    customLogic?: string;
  };
  notifications: {
    onError: boolean;
    onCircuitOpen: boolean;
    onCircuitClose: boolean;
    onDeadLetter: boolean;
    channels: ('email' | 'slack' | 'teams' | 'webhook' | 'in_app')[];
    recipients: string[];
  };
}

export interface MonitoringConfig {
  enabled: boolean;
  metrics: {
    collectLatency: boolean;
    collectThroughput: boolean;
    collectErrorRate: boolean;
    collectAvailability: boolean;
    customMetrics: string[];
  };
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
    logRequests: boolean;
    logResponses: boolean;
    logErrors: boolean;
    maskSensitiveFields: string[];
    maxBodySize: number;
  };
  alerting: {
    enabled: boolean;
    rules: AlertRule[];
  };
  tracing: {
    enabled: boolean;
    sampleRate: number;
    propagator: 'w3c' | 'b3' | 'jaeger';
  };
  healthChecks: {
    enabled: boolean;
    interval: number;
    timeout: number;
    endpoints: string[];
  };
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne';
  threshold: number;
  window: number;
  severity: 'info' | 'warning' | 'critical';
  channels: ('email' | 'slack' | 'teams' | 'webhook' | 'in_app')[];
  recipients: string[];
  cooldown: number;
}

export interface WebhookConfig {
  id: string;
  name: string;
  url: string;
  events: string[];
  secret: string;
  headers: Record<string, string>;
  retryConfig: {
    maxAttempts: number;
    baseDelay: number;
    maxDelay: number;
  };
  timeout: number;
  isActive: boolean;
  filter?: WebhookFilter;
}

export interface WebhookFilter {
  field: string;
  operator: 'eq' | 'ne' | 'in' | 'nin' | 'contains' | 'starts_with' | 'ends_with';
  value: any;
}

export interface ConnectorTestResult {
  lastTestedAt?: Date;
  status: 'success' | 'failed' | 'partial';
  latency: number;
  tests: ConnectorTestCase[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
  };
}

export interface ConnectorTestCase {
  name: string;
  endpoint: string;
  status: 'passed' | 'failed' | 'skipped';
  latency: number;
  error?: string;
  responseCode?: number;
  responseBody?: any;
}

export interface ConnectorError {
  code: string;
  message: string;
  details?: any;
  timestamp: Date;
  endpoint?: string;
  requestId?: string;
  recoverable: boolean;
  retryCount: number;
}

export interface ConnectorMetrics {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  avgLatency: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
  throughput: number;
  errorRate: number;
  availability: number;
  lastCalculated: Date;
  byEndpoint: Record<string, EndpointMetrics>;
  byStatusCode: Record<number, number>;
  byErrorType: Record<string, number>;
}

export interface EndpointMetrics {
  requests: number;
  successes: number;
  failures: number;
  avgLatency: number;
  errorRate: number;
}

export interface IntegrationSyncLog {
  id: string;
  connector_id: string;
  connector: IntegrationConnector;
  organization_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'partial' | 'cancelled';
  trigger: SyncTrigger;
  direction: SyncDirection;
  startedAt: Date;
  completedAt?: Date;
  duration: number;
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsDeleted: number;
  recordsSkipped: number;
  recordsFailed: number;
  errors: SyncError[];
  warnings: SyncWarning[];
  metadata: Record<string, any>;
  created_at: Date;
}

export interface SyncError {
  recordId?: string;
  field?: string;
  code: string;
  message: string;
  severity: 'warning' | 'error' | 'critical';
  recoverable: boolean;
  context?: Record<string, any>;
}

export interface SyncWarning {
  recordId?: string;
  field?: string;
  code: string;
  message: string;
  context?: Record<string, any>;
}
