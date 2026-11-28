export interface SubgraphConfig {
  name: string;
  url: string;
  routingUrl?: string;
  schema?: string;
  healthCheckUrl?: string;
  headers?: Record<string, string>;
  timeout?: number;
  retryAttempts?: number;
  circuitBreaker?: CircuitBreakerConfig;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  threshold: number;
  timeout: number;
  resetTimeout: number;
}

export interface SubgraphHealth {
  name: string;
  status: 'unknown' | 'healthy' | 'degraded' | 'unhealthy';
  latency: number;
  lastCheck: Date;
  details?: Record<string, any>;
  error?: string;
}

export interface GatewayMetrics {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageLatencyMs: number;
  subgraphLatencies: Map<string, number>;
  errorRates: Map<string, number>;
  requestsPerMinute: number;
  cacheHitRate: number;
}

export interface GraphQLOperation {
  query: string;
  variables?: Record<string, any>;
  operationName?: string;
  context?: Record<string, any>;
}

export interface FederatedSchema {
  sdl: string;
  subgraphs: SubgraphConfig[];
  hash: string;
  composedAt: Date;
  compositionErrors?: CompositionError[];
}

export interface CompositionError {
  code: string;
  message: string;
  subgraph: string;
  path?: string;
  severity: 'error' | 'warning';
}

export interface SubgraphRegistration {
  name: string;
  url: string;
  schema: string;
  version: string;
  metadata?: Record<string, any>;
}

export interface SchemaCheckResult {
  valid: boolean;
  breakingChanges: BreakingChange[];
  warnings: SchemaWarning[];
  affectedOperations: string[];
}

export interface BreakingChange {
  type: string;
  description: string;
  path: string;
  severity: 'breaking' | 'dangerous';
}

export interface SchemaWarning {
  type: string;
  description: string;
  path: string;
}

export interface GatewayConfig {
  port: number;
  cors: CorsConfig;
  rateLimiting: RateLimitConfig;
  caching: CacheConfig;
  tracing: TracingConfig;
  logging: LoggingConfig;
  security: SecurityConfig;
}

export interface CorsConfig {
  enabled: boolean;
  origins: string[];
  credentials: boolean;
  maxAge: number;
}

export interface RateLimitConfig {
  enabled: boolean;
  windowMs: number;
  maxRequests: number;
  skipSuccessfulRequests: boolean;
  skipFailedRequests: boolean;
  keyGenerator?: (req: any) => string;
}

export interface CacheConfig {
  enabled: boolean;
  ttl: number;
  maxSize: number;
  store: 'memory' | 'redis';
  redis?: RedisConfig;
}

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
  keyPrefix: string;
}

export interface TracingConfig {
  enabled: boolean;
  samplingRate: number;
  exporter: 'jaeger' | 'zipkin' | 'otlp' | 'console';
  endpoint?: string;
}

export interface LoggingConfig {
  level: 'error' | 'warn' | 'info' | 'debug' | 'verbose';
  format: 'json' | 'pretty';
  destination: 'console' | 'file' | 'both';
  filePath?: string;
}

export interface SecurityConfig {
  csrfPrevention: boolean;
  xssProtection: boolean;
  hsts: boolean;
  contentSecurityPolicy: boolean;
  allowedOrigins: string[];
}
