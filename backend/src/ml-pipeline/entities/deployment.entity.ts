import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { ModelVersion } from './model-version.entity';
import { ModelMonitor } from './model-monitor.entity';

export enum DeploymentStatus {
  PENDING = 'pending',
  DEPLOYING = 'deploying',
  RUNNING = 'running',
  FAILED = 'failed',
  STOPPED = 'stopped',
  ROLLING_BACK = 'rolling_back',
  ROLLED_BACK = 'rolled_back',
  DECOMMISSIONED = 'decommissioned',
}

export enum DeploymentStrategy {
  RECREATE = 'recreate',
  ROLLING = 'rolling',
  BLUE_GREEN = 'blue_green',
  CANARY = 'canary',
  SHADOW = 'shadow',
  A_B_TEST = 'a_b_test',
}

export enum DeploymentTarget {
  KUBERNETES = 'kubernetes',
  VERTEX_AI = 'vertex_ai',
  SAGEMAKER = 'sagemaker',
  AZURE_ML = 'azure_ml',
  CLOUD_RUN = 'cloud_run',
  LAMBDA = 'lambda',
  EDGE = 'edge',
  ON_PREMISE = 'on_premise',
  CUSTOM = 'custom',
}

@Entity('ml_deployments')
@Index(['modelVersionId', 'status'])
@Index(['deploymentId'])
@Index(['target'])
export class Deployment {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  modelVersionId: string;

  @ManyToOne(() => ModelVersion, mv => mv.deployments)
  @JoinColumn({ name: 'modelVersionId' })
  modelVersion: ModelVersion;

  @OneToMany(() => ModelMonitor, monitor => monitor.deployment)
  monitors: ModelMonitor[];

  @Column('varchar', { length: 100 })
  deploymentId: string;

  @Column('varchar', { length: 255 })
  name: string;

  @Column({ type: 'enum', enum: DeploymentStatus, default: DeploymentStatus.PENDING })
  status: DeploymentStatus;

  @Column({ type: 'enum', enum: DeploymentStrategy, default: DeploymentStrategy.ROLLING })
  strategy: DeploymentStrategy;

  @Column({ type: 'enum', enum: DeploymentTarget })
  target: DeploymentTarget;

  @Column('jsonb', { nullable: true })
  targetConfig: TargetConfig;

  @Column('jsonb', { nullable: true })
  infrastructure: InfrastructureConfig;

  @Column('jsonb', { nullable: true })
  networking: NetworkingConfig;

  @Column('jsonb', { nullable: true })
  security: SecurityConfig;

  @Column('jsonb', { nullable: true })
  autoscaling: AutoscalingConfig;

  @Column('jsonb', { nullable: true })
  monitoring: MonitoringConfig;

  @Column('jsonb', { nullable: true })
  trafficSplit: TrafficSplitConfig;

  @Column('jsonb', { nullable: true })
  healthChecks: HealthCheckConfig;

  @Column('jsonb', { nullable: true })
  rollbackConfig: RollbackConfig;

  @Column('timestamp', { nullable: true })
  deployedAt: Date;

  @Column('timestamp', { nullable: true })
  lastUpdatedAt: Date;

  @Column('timestamp', { nullable: true })
  stoppedAt: Date;

  @Column('text', { nullable: true })
  error: string;

  @Column('jsonb', { nullable: true })
  metrics: DeploymentMetrics;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface TargetConfig {
  cluster?: string;
  namespace?: string;
  region?: string;
  project?: string;
  account?: string;
  endpoint?: string;
}

export type SecurityConfig = Record<string, unknown>;

export interface DNSRecord {
  name: string;
  type: 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'SRV';
  value: string;
  ttl?: number;
  priority?: number;
}

export interface MonitoringConfig {
  enabled: boolean;
  metricsPort: number;
  metricsPath: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  tracingEnabled: boolean;
  tracingSampleRate: number;
  alerts: DeploymentAlertRule[];
}

export interface DeploymentAlertRule {
  name: string;
  metric: string;
  condition: 'greater_than' | 'less_than' | 'equal' | 'not_equal';
  threshold: number;
  duration: number;
  severity: 'info' | 'warning' | 'critical';
  channels: string[];
}

export interface RollbackConfig {
  enabled: boolean;
  triggerMetrics: RollbackTrigger[];
  maxRollbacksPerHour: number;
  notifyChannels: string[];
}

export interface RollbackTrigger {
  metric: string;
  condition: 'greater_than' | 'less_than';
  threshold: number;
  duration: number;
}

export interface InfrastructureConfig {
  compute: ComputeConfig;
  storage: StorageConfig;
  gpu?: GPUConfig;
}

export interface ComputeConfig {
  instanceType: string;
  cpu: string;
  memory: string;
  replicas: number;
  minReplicas: number;
  maxReplicas: number;
}

export interface StorageConfig {
  modelStorage: string;
  cacheStorage: string;
  logStorage: string;
  persistence: boolean;
}

export interface GPUConfig {
  enabled: boolean;
  type: string;
  count: number;
  memory: string;
}

export interface NetworkingConfig {
  ingress: IngressConfig;
  egress: EgressConfig;
  serviceMesh: ServiceMeshConfig;
  dns: DNSConfig;
}

export interface IngressConfig {
  enabled: boolean;
  host: string;
  path: string;
  tls: TLSConfig;
  rateLimit: RateLimitConfig;
  auth: AuthConfig;
}

export interface EgressConfig {
  allowedDomains: string[];
  blockedIPs: string[];
  proxy: ProxyConfig;
}

export interface ServiceMeshConfig {
  enabled: boolean;
  provider: 'istio' | 'linkerd' | 'consul' | 'custom';
  mTLS: boolean;
  trafficPolicy: TrafficPolicyConfig;
}

export interface DNSConfig {
  internalDomain: string;
  externalDomain: string;
  customRecords: DNSRecord[];
}

export interface TrafficPolicyConfig {
  timeout: number;
  retries: number;
  circuitBreaker: CircuitBreakerConfig;
  loadBalancer: LoadBalancerConfig;
}

export interface TLSConfig {
  enabled: boolean;
  certManager: boolean;
  certSecret?: string;
  minVersion: string;
  ciphers: string[];
}

export interface RateLimitConfig {
  requestsPerSecond: number;
  burst: number;
}

export interface AuthConfig {
  type: 'none' | 'api_key' | 'jwt' | 'oauth2' | 'mtls';
  config: Record<string, any>;
}

export interface ProxyConfig {
  enabled: boolean;
  url: string;
  auth: Record<string, any>;
}

export interface CircuitBreakerConfig {
  enabled: boolean;
  threshold: number;
  timeout: number;
  resetTimeout: number;
}

export interface LoadBalancerConfig {
  algorithm: 'round_robin' | 'least_connections' | 'ip_hash' | 'least_request';
  stickySessions: boolean;
}

export interface TrafficSplitConfig {
  strategy: 'percentage' | 'mirror' | 'header' | 'cookie';
  splits: TrafficSplit[];
  stickySessions: boolean;
}

export interface TrafficSplit {
  service: string;
  weight: number;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
}

export interface HealthCheckConfig {
  liveness: ProbeConfig;
  readiness: ProbeConfig;
  startup: ProbeConfig;
}

export interface ProbeConfig {
  path: string;
  port: number;
  initialDelay: number;
  period: number;
  timeout: number;
  failureThreshold: number;
  successThreshold: number;
}

export interface DeploymentMetrics {
  requestsPerSecond: number;
  latencyP50: number;
  latencyP95: number;
  latencyP99: number;
  errorRate: number;
  cpuUtilization: number;
  memoryUtilization: number;
  gpuUtilization: number;
  throughput: number;
  availability: number;
}

export interface DeploymentConfig {
  replicas: number;
  resources: ResourceRequirements;
  autoscaling: AutoscalingConfig;
  endpoints: EndpointConfig[];
  healthChecks: HealthCheckConfig;
  rollingUpdate: RollingUpdateConfig;
}

export interface ResourceRequirements {
  cpu: string;
  memory: string;
  gpu?: string;
  gpuType?: string;
}

export interface AutoscalingConfig {
  enabled: boolean;
  minReplicas: number;
  maxReplicas: number;
  targetCPUUtilization: number;
  targetMemoryUtilization: number;
  customMetrics: CustomMetric[];
}

export interface CustomMetric {
  name: string;
  target: number;
  type: 'utilization' | 'average' | 'value';
}

export interface EndpointConfig {
  name: string;
  path: string;
  protocol: 'http' | 'grpc' | 'websocket';
  authentication: 'none' | 'api_key' | 'jwt' | 'mtls' | 'oauth2';
  rateLimit: RateLimitConfig;
  timeout: number;
  retries: number;
}

export interface RollingUpdateConfig {
  maxSurge: number;
  maxUnavailable: number;
  partitionUpdateTimeout: number;
  progressDeadlineSeconds: number;
}
