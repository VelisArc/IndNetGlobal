/**
 * API SDK Type Definitions
 * Comprehensive TypeScript types for IndNetGlobal API SDK Generation
 */

// ============================================================
// Core Types
// ============================================================

export interface ApiMetadata {
  api_id: string;
  name: string;
  description: string;
  version: string;
  base_url: string;
  authentication: ApiAuthentication;
  endpoints: ApiEndpoint[];
  schemas: Record<string, ApiSchema>;
}

export interface ApiAuthentication {
  type: 'bearer' | 'apiKey' | 'oauth2' | 'basic';
  bearer?: {
    tokenHeader: string;
    tokenPrefix?: string;
  };
  apiKey?: {
    headerName: string;
    paramName?: string;
  };
  oauth2?: {
    authorizationUrl: string;
    tokenUrl: string;
    scopes: string[];
  };
  basic?: {
    usernameHeader: string;
    passwordHeader: string;
  };
}

export interface ApiEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  description: string;
  operationId: string;
  parameters: ApiParameter[];
  requestBody?: ApiRequestBody;
  responses: ApiResponseDefinition[];
  deprecated: boolean;
  tags: string[];
}

export interface ApiParameter {
  name: string;
  in: 'query' | 'path' | 'header' | 'cookie';
  required: boolean;
  description: string;
  schema: ApiSchema;
  example?: any;
  defaultValue?: any;
}

export interface ApiRequestBody {
  content: Record<string, ApiMediaType>;
  required: boolean;
  description: string;
}

export interface ApiMediaType {
  schema: ApiSchema;
  example?: any;
  examples?: Record<string, ApiExample>;
}

export interface ApiExample {
  summary: string;
  value: any;
  description: string;
}

export interface ApiResponseDefinition {
  statusCode: number;
  description: string;
  headers: Record<string, ApiHeader>;
  content: Record<string, ApiMediaType>;
}

export interface ApiHeader {
  description: string;
  schema: ApiSchema;
  example?: string;
}

export interface ApiSchema {
  type?: string;
  format?: string;
  nullable?: boolean;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  required?: string[];
  properties?: Record<string, ApiSchema>;
  items?: ApiSchema;
  additionalProperties?: ApiSchema | boolean;
  $ref?: string;
  allOf?: ApiSchema[];
  oneOf?: ApiSchema[];
  anyOf?: ApiSchema[];
}

// ============================================================
// SDK Generation Types
// ============================================================

export interface SdkGenerationOptions {
  language: SdkLanguage;
  name: string;
  description: string;
  package_name?: string;
  version?: string;
  output_format?: 'json' | 'yaml';
  include_examples?: boolean;
  include_types?: boolean;
  auth_type?: 'bearer' | 'apiKey' | 'oauth2' | 'none';
  token_header?: string;
  custom_headers?: Record<string, string>;
  timeout_ms?: number;
  retry_config?: SdkRetryConfig;
  middleware?: SdkMiddleware[];
  validation?: SdkValidationOptions;
  naming_conventions?: SdkNamingConventions;
  documentation?: SdkDocumentationOptions;
  testing?: SdkTestingOptions;
  deployment?: SdkDeploymentOptions;
}

export interface SdkRetryConfig {
  max_attempts: number;
  backoff_strategy: 'exponential' | 'linear' | 'fixed';
  initial_delay_ms: number;
  max_delay_ms: number;
  retry_on_status_codes: number[];
  retry_on_errors: string[];
}

export interface SdkMiddleware {
  name: string;
  type: 'request' | 'response' | 'error';
  before?: string;
  after?: string;
  error?: string;
}

export interface SdkValidationOptions {
  enabled: boolean;
  schema_validation: boolean;
  request_validation: boolean;
  response_validation: boolean;
  strict_mode: boolean;
  custom_validators?: Record<string, string>;
}

export interface SdkNamingConventions {
  method_names?: 'camelCase' | 'snakeCase' | 'PascalCase' | 'lowercase';
  parameter_names?: 'camelCase' | 'snakeCase' | 'lowercase';
  class_names?: 'PascalCase' | 'CamelCase';
  file_names?: 'kebab-case' | 'snake_case' | 'PascalCase';
}

export interface SdkDocumentationOptions {
  generate_readme: boolean;
  include_examples: boolean;
  example_language?: SdkLanguage;
  api_reference: 'html' | 'markdown' | 'json';
  changelog: boolean;
  installation_instructions: boolean;
}

export interface SdkTestingOptions {
  generate_tests: boolean;
  test_framework?: 'jest' | 'mocha' | 'pytest' | 'junit' | 'unittest';
  integration_tests: boolean;
  contract_tests: boolean;
  mock_data_generation: boolean;
}

export interface SdkDeploymentOptions {
  publish_to_npm: boolean;
  npm_package_name?: string;
  publish_to_pypi: boolean;
  pypi_package_name?: string;
  publish_to_maven: boolean;
  maven_group_id?: string;
  generate_github_repo: boolean;
}

export interface GeneratedSdk {
  api_id: string;
  api_name: string;
  language: SdkLanguage;
  name: string;
  description: string;
  version: string;
  download_url?: string;
  download_token?: string;
  expires_at?: string;
  download_count: number;
  is_featured: boolean;
  config?: SdkGenerationOptions;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Language-Specific Types
// ============================================================

export enum SdkLanguage {
  JAVASCRIPT = 'javascript',
  TYPESCRIPT = 'typescript',
  PYTHON = 'python',
  JAVA = 'java',
  GO = 'go',
  CS_HARNESS = 'csharp',
  RUBY = 'ruby',
  PHP = 'php',
  RUST = 'rust',
  SWIFT = 'swift',
  KOTLIN = 'kotlin',
  R = 'r',
  LUA = 'lua',
}

export interface JavaScriptSdkConfig {
  framework: 'vanilla' | 'axios' | 'fetch' | 'node';
  module_system: 'commonjs' | 'esm' | 'umd';
  bundler: 'webpack' | 'rollup' | 'parcel' | 'none';
  include_types: boolean;
  include_examples: boolean;
  async_pattern: 'promises' | 'async-await' | 'callbacks';
}

export interface TypeScriptSdkConfig extends JavaScriptSdkConfig {
  strict_mode: boolean;
  target_es_version: 'es5' | 'es6' | 'es2015' | 'es2017' | 'es2018' | 'es2019' | 'es2020' | 'esnext';
  module_resolution: 'node' | 'classic' | 'bare';
  declaration: boolean;
  declaration_map: boolean;
}

export interface PythonSdkConfig {
  version: '2.7' | '3.6' | '3.7' | '3.8' | '3.9' | '3.10' | '3.11';
  package_style: 'standard' | 'flat' | 'namespace';
  type_hints: 'pyright' | 'mypy' | 'stub_only' | 'none';
  documentation_style: 'sphinx' | 'google' | 'numpy' | 'none';
  test_generator: 'pytest' | 'unittest' | 'none';
}

export interface JavaSdkConfig {
  source_compatibility: '1.8' | '9' | '11' | '17' | '21';
  target_compatibility: '1.8' | '9' | '11' | '17' | '21';
  module_system: 'java8' | 'java9-modules' | 'none';
  build_tool: 'maven' | 'gradle' | 'sbt' | 'none';
  http_client: 'apache' | 'okhttp' | 'java11-httpclient' | 'netty';
  json_library: 'jackson' | 'gson' | 'moshi' | 'none';
}

export interface GoSdkConfig {
  go_version: string;
  module_mode: boolean;
  vendor_dependencies: boolean;
  struct_tags: 'json' | 'yaml' | 'db' | 'all';
  error_handling: 'wrapped' | 'sentinel' | 'custom';
  testing_framework: 'standard' | 'testify' | 'stretchr' | 'none';
}

export interface CSharpSdkConfig {
  dotnet_version: string;
  target_framework: string;
  package_management: 'nuget' | 'paket' | 'none';
  http_client: 'HttpClient' | 'RestSharp' | 'Flurl' | 'Refit';
  json_library: 'System.Text.Json' | 'Newtonsoft.Json' | 'ServiceStack.Text';
  async_pattern: 'Task-based' | 'async-await' | 'Event-based';
}

// ============================================================
// SDK Statistics and Analytics
// ============================================================

export interface SdkStatistics {
  total_downloads: number;
  unique_users: number;
  total_requests: number;
  avg_response_time_ms: number;
  error_rate_percent: number;
  top_endpoints: string[];
  active_users: number;
  version_distribution: Record<string, number>;
  platform_distribution: Record<SdkLanguage, number>;
  download_trends: DailyDownload[];
  error_trends: DailyError[];
}

export interface DailyDownload {
  date: string;
  count: number;
}

export interface DailyError {
  date: string;
  count: number;
  error_types: Record<string, number>;
}

// ============================================================
// SDK Health and Monitoring
// ============================================================

export interface SdkHealth {
  is_healthy: boolean;
  version: string;
  api_status: ApiHealthStatus;
  last_check: string;
  uptime_percent: number;
  response_time_ms: number;
  error_count: number;
  warnings: string[];
  errors: string[];
}

export interface ApiHealthStatus {
  status: 'healthy' | 'degraded' | 'critical';
  endpoints_up: number;
  endpoints_total: number;
  slowest_endpoint_ms: number;
  fastest_endpoint_ms: number;
  avg_response_time_ms: number;
  error_rate: number;
  last_incident?: Incident;
}

export interface Incident {
  timestamp: string;
  duration: string;
  affected_endpoints: string[];
  resolution: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

// ============================================================
// API Discovery and Search Types
// ============================================================

export interface ApiDiscoveryFilter {
  tags?: string[];
  categories?: string[];
  search?: string;
  status?: ApiDefinitionStatus;
  created_after?: Date;
  created_before?: Date;
  updated_after?: Date;
  updated_before?: Date;
}

export interface ApiDiscoveryResult {
  apis: ApiDiscoveryItem[];
  total_count: number;
  page: number;
  limit: number;
  filters: ApiDiscoveryFilter;
}

export interface ApiDiscoveryItem {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  version: number;
  status: ApiDefinitionStatus;
  created_at: Date;
  updated_at: Date;
  endpoint_count: number;
  last_updated_by: string;
}

export interface ApiDefinitionStatus {
  draft: boolean;
  in_review: boolean;
  approved: boolean;
  published: boolean;
  deprecated: boolean;
  archived: boolean;
}

// ============================================================
// Compatibility and Migration Types
// ============================================================

export interface ApiCompatibilityReport {
  api_id: string;
  api_name: string;
  target_version: string;
  compatibility_report: {
    breaking_changes: BreakingChange[];
    deprecated_endpoints: DeprecatedEndpoint[];
    new_features: NewFeature[];
    contracts_affected: number;
  };
  migration_path_available: boolean;
  migration_steps?: MigrationStep[];
}

export interface BreakingChange {
  endpoint: string;
  method: string;
  change_type: 'removed' | 'signature_changed' | 'behavior_changed';
  description: string;
  impact: 'low' | 'medium' | 'high';
  migration_guide?: string;
}

export interface DeprecatedEndpoint {
  endpoint: string;
  method: string;
  deprecated_in_version: string;
  will_be_removed_in_version: string;
  alternative_endpoint?: string;
}

export interface NewFeature {
  endpoint: string;
  method: string;
  description: string;
  added_in_version: string;
  impact: 'low' | 'medium' | 'high';
}

export interface MigrationStep {
  order: number;
  description: string;
  affected_endpoints: string[];
  estimated_time_hours: number;
  automated: boolean;
  verification_steps: string[];
}

// ============================================================
// Usage Statistics Types
// ============================================================

export interface ApiUsageStats {
  api_id: string;
  period_days: number;
  total_requests: number;
  unique_consumers: number;
  avg_response_time_ms: number;
  p95_response_time_ms: number;
  error_rate: number;
  peak_hour: number;
  top_endpoints: EndpointUsage[];
  request_distribution: HourlyDistribution[];
  consumer_distribution: ConsumerDistribution[];
  error_distribution: ErrorDistribution[];
}

export interface EndpointUsage {
  endpoint: string;
  method: string;
  request_count: number;
  avg_response_time_ms: number;
  error_rate: number;
  popularity_rank: number;
}

export interface HourlyDistribution {
  hour: number;
  request_count: number;
}

export interface ConsumerDistribution {
  consumer_type: string;
  request_count: number;
  percentage: number;
}

export interface ErrorDistribution {
  error_type: string;
  count: number;
  percentage: number;
  affected_endpoints: string[];
}

// ============================================================
// Lifecycle Metrics Types
// ============================================================

export interface ApiLifecycleMetrics {
  metrics: LifecycleApiMetric[];
  summary: {
    total_apis: number;
    high_risk: number;
    medium_risk: number;
    low_risk: number;
    average_stability: number;
  };
}

export interface LifecycleApiMetric {
  api_id: string;
  api_name: string;
  version: number;
  status: string;
  first_release_at: Date | null;
  days_since_release: number;
  stability_score: number;
  deprecation_risk: 'low' | 'medium' | 'high';
  recommended_actions: string[];
}

// ============================================================
// SDK Download Types
// ============================================================

export interface SdkDownloadRequest {
  download_token: string;
  format?: 'file' | 'stream' | 'buffer';
  include_dependencies: boolean;
  minify: boolean;
}

export interface SdkDownloadResponse {
  download_url: string;
  content: string;
  content_type: string;
  filename: string;
  size_bytes: number;
  download_token: string;
  expires_at: string;
}

// ============================================================
// Utility Types
// ============================================================

export type SDKLanguageMap = {
  [SdkLanguage.JAVASCRIPT]: JavaScriptSdkConfig;
  [SdkLanguage.TYPESCRIPT]: TypeScriptSdkConfig;
  [SdkLanguage.PYTHON]: PythonSdkConfig;
  [SdkLanguage.JAVA]: JavaSdkConfig;
  [SdkLanguage.GO]: GoSdkConfig;
  [SdkLanguage.CS_HARNESS]: CSharpSdkConfig;
};

export interface SDKGenerator {
  generate(metadata: ApiMetadata, options: SdkGenerationOptions): Promise<string>;
  validate(options: SdkGenerationOptions): Promise<boolean>;
  listSupportedLanguages(): SdkLanguage[];
  getTemplate(language: SdkLanguage): Promise<string>;
}

// ============================================================
// Default Export Factory Functions
// ============================================================

export function createJavaScriptSdkConfig(options: Partial<JavaScriptSdkConfig> = {}): JavaScriptSdkConfig {
  return {
    framework: 'axios',
    module_system: 'commonjs',
    bundler: 'webpack',
    include_types: true,
    include_examples: true,
    async_pattern: 'promises',
    ...options,
  };
}

export function createTypeScriptSdkConfig(options: Partial<TypeScriptSdkConfig> = {}): TypeScriptSdkConfig {
  return {
    ...createJavaScriptSdkConfig(options),
    strict_mode: true,
    target_es_version: 'es2020',
    module_resolution: 'node',
    declaration: true,
    declaration_map: true,
    ...options,
  };
}

export function createPythonSdkConfig(options: Partial<PythonSdkConfig> = {}): PythonSdkConfig {
  return {
    version: '3.10',
    package_style: 'standard',
    type_hints: 'pyright',
    documentation_style: 'sphinx',
    test_generator: 'pytest',
    ...options,
  };
}