import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { RegionConfiguration } from './region-configuration.entity';
import { DataPartition } from './data-partition.entity';
import { LatencyMetrics } from './latency-metrics.entity';

export enum RegionStatus {
  ACTIVE = 'active',
  STANDBY = 'standby',
  MAINTENANCE = 'maintenance',
  DEGRADED = 'degraded',
  OFFLINE = 'offline',
  DECOMMISSIONED = 'decommissioned',
}

export enum RegionRole {
  PRIMARY = 'primary',
  SECONDARY = 'secondary',
  TERTIARY = 'tertiary',
  READ_REPLICA = 'read_replica',
  DISASTER_RECOVERY = 'disaster_recovery',
}

export enum CloudProvider {
  AWS = 'aws',
  GCP = 'gcp',
  AZURE = 'azure',
  ALIBABA = 'alibaba',
  ORACLE = 'oracle',
  ON_PREMISE = 'on_premise',
  HYBRID = 'hybrid',
}

@Entity('regions')
@Index(['organizationId', 'code'], { unique: true })
@Index(['status'])
@Index(['role'])
export class Region {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 50 })
  code: string;

  @Column('varchar', { length: 100 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RegionStatus, default: RegionStatus.ACTIVE })
  status: RegionStatus;

  @Column({ type: 'enum', enum: RegionRole, default: RegionRole.SECONDARY })
  role: RegionRole;

  @Column({ type: 'enum', enum: CloudProvider })
  cloudProvider: CloudProvider;

  @Column('varchar', { length: 100 })
  cloudRegion: string;

  @Column('varchar', { length: 100, nullable: true })
  availabilityZone: string;

  @Column('varchar', { length: 100, nullable: true })
  dataCenter: string;

  @Column('decimal', { precision: 10, scale: 6, nullable: true })
  latitude: string;

  @Column('decimal', { precision: 10, scale: 6, nullable: true })
  longitude: string;

  @Column('varchar', { length: 10, nullable: true })
  timezone: string;

  @Column('varchar', { length: 10, nullable: true })
  currency: string;

  @Column('varchar', { length: 10, nullable: true })
  language: string;

  @Column('jsonb', { nullable: true })
  compliance: ComplianceConfig;

  @Column('jsonb', { nullable: true })
  dataResidency: DataResidencyConfig;

  @Column('jsonb', { nullable: true })
  networkConfig: NetworkConfig;

  @Column('jsonb', { nullable: true })
  capacity: CapacityConfig;

  @Column('jsonb', { nullable: true })
  costConfig: CostConfig;

  @Column('jsonb', { nullable: true })
  drConfig: DisasterRecoveryConfig;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('timestamp', { nullable: true })
  activatedAt: Date;

  @Column('timestamp', { nullable: true })
  lastHealthCheck: Date;

  @OneToMany(() => RegionConfiguration, (configuration) => configuration.region)
  configurations: RegionConfiguration[];

  @OneToMany(() => DataPartition, (partition) => partition.region)
  partitions: DataPartition[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface ComplianceConfig {
  regulations: string[];
  certifications: string[];
  dataProtectionOfficer: string;
  auditFrequency: string;
  dataRetentionDays: number;
  encryptionAtRest: boolean;
  encryptionInTransit: boolean;
  auditLogging: boolean;
}

export interface DataResidencyConfig {
  required: boolean;
  allowedCountries: string[];
  restrictedCountries: string[];
  dataTypes: DataTypeResidency[];
  crossBorderTransfer: CrossBorderConfig;
}

export interface DataTypeResidency {
  dataType: string;
  allowedRegions: string[];
  encryptionRequired: boolean;
}

export interface CrossBorderConfig {
  allowed: boolean;
  requiresApproval: boolean;
  approvedMechanisms: string[];
  dpaRequired: boolean;
}

export interface NetworkConfig {
  vpcCidr: string;
  subnets: SubnetConfig[];
  peering: PeeringConfig[];
  vpn: VPNConfig;
  dns: DNSConfig;
  loadBalancer: LoadBalancerConfig;
  cdn: CDNConfig;
  waf: WAFConfig;
}

export interface SubnetConfig {
  name: string;
  cidr: string;
  type: 'public' | 'private' | 'protected' | 'database';
  availabilityZone: string;
  routeTable: string;
}

export interface PeeringConfig {
  peerRegionId: string;
  peerVpcId: string;
  status: 'active' | 'pending' | 'deleted';
  bandwidth: string;
}

export interface VPNConfig {
  enabled: boolean;
  type: 'site-to-site' | 'client' | 'transit-gateway';
  gatewayId: string;
  tunnels: VPNTunnel[];
}

export interface VPNTunnel {
  id: string;
  peerIp: string;
  preSharedKey: string;
  insideCidr: string;
  bgp: boolean;
  status: 'up' | 'down';
}

export interface DNSConfig {
  hostedZoneId: string;
  privateHostedZone: boolean;
  records: DNSRecord[];
  resolverEndpoints: ResolverEndpoint[];
}

export interface DNSRecord {
  name: string;
  type: 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'SRV';
  value: string;
  ttl: number;
  weight?: number;
  region?: string;
}

export interface ResolverEndpoint {
  id: string;
  direction: 'inbound' | 'outbound';
  ipAddresses: string[];
  securityGroups: string[];
}

export interface LoadBalancerConfig {
  type: 'application' | 'network' | 'gateway';
  scheme: 'internet-facing' | 'internal';
  subnets: string[];
  securityGroups: string[];
  sslPolicy: string;
  accessLogs: AccessLogConfig;
}

export interface AccessLogConfig {
  enabled: boolean;
  bucket: string;
  prefix: string;
  interval: number;
}

export interface CDNConfig {
  enabled: boolean;
  distributionId: string;
  domainName: string;
  origins: CDNOrigin[];
  behaviors: CDNBehavior[];
  geoRestriction: GeoRestrictionConfig;
}

export interface CDNOrigin {
  id: string;
  domainName: string;
  originPath: string;
  customHeaders: Record<string, string>;
  originShield: boolean;
}

export interface CDNBehavior {
  pathPattern: string;
  targetOriginId: string;
  viewerProtocolPolicy: 'allow-all' | 'redirect-to-https' | 'https-only';
  allowedMethods: string[];
  cachedMethods: string[];
  compress: boolean;
  cachePolicyId: string;
  lambdaFunctionAssociations: LambdaFunctionAssociation[];
}

export interface LambdaFunctionAssociation {
  eventType: 'viewer-request' | 'viewer-response' | 'origin-request' | 'origin-response';
  functionArn: string;
  includeBody: boolean;
}

export interface GeoRestrictionConfig {
  restrictionType: 'none' | 'whitelist' | 'blacklist';
  countries: string[];
}

export interface WAFConfig {
  enabled: boolean;
  webAclId: string;
  rules: WAFRule[];
  logging: WAFLoggingConfig;
}

export interface WAFRule {
  name: string;
  priority: number;
  action: 'allow' | 'block' | 'count' | 'captcha' | 'challenge';
  statement: WAFStatement;
  visibilityConfig: WAFVisibilityConfig;
}

export interface WAFStatement {
  type: 'ip-match' | 'geo-match' | 'rate-based' | 'regex' | 'sql-injection' | 'xss' | 'size-constraint' | 'byte-match' | 'managed-rule-group';
  config: Record<string, any>;
}

export interface WAFVisibilityConfig {
  sampledRequestsEnabled: boolean;
  cloudWatchMetricsEnabled: boolean;
  metricName: string;
}

export interface WAFLoggingConfig {
  enabled: boolean;
  destination: 'kinesis' | 's3' | 'cloudwatch';
  destinationConfig: Record<string, any>;
  redactedFields: string[];
}

export interface CapacityConfig {
  compute: ComputeCapacity;
  storage: StorageCapacity;
  network: NetworkCapacity;
  database: DatabaseCapacity;
}

export interface ComputeCapacity {
  cpuCores: number;
  memoryGB: number;
  gpuCount: number;
  gpuType: string;
  maxInstances: number;
  instanceTypes: string[];
}

export interface StorageCapacity {
  blockStorageGB: number;
  objectStorageGB: number;
  fileStorageGB: number;
  backupStorageGB: number;
  throughputMBps: number;
  iops: number;
}

export interface NetworkCapacity {
  bandwidthGbps: number;
  interRegionGbps: number;
  vpcEndpoints: number;
  natGateways: number;
}

export interface DatabaseCapacity {
  maxConnections: number;
  maxStorageGB: number;
  readReplicas: number;
  instanceClasses: string[];
}

export interface CostConfig {
  currency: string;
  pricingModel: 'on-demand' | 'reserved' | 'spot' | 'savings-plan';
  budgetMonthly: number;
  alertThreshold: number;
  costAllocationTags: string[];
  showbackEnabled: boolean;
}

export interface DisasterRecoveryConfig {
  rpoSeconds: number;
  rtoSeconds: number;
  backupRegionId: string;
  replicationMode: 'sync' | 'async' | 'semi-sync';
  failoverPolicy: 'automatic' | 'manual' | 'supervised';
  backupSchedule: BackupSchedule;
  testingSchedule: TestingSchedule;
  runbookUrl: string;
  contacts: DRContact[];
}

export interface BackupSchedule {
  fullBackupCron: string;
  incrementalBackupCron: string;
  retentionDays: number;
  crossRegionCopy: boolean;
  encryptionEnabled: boolean;
}

export interface TestingSchedule {
  enabled: boolean;
  frequency: 'monthly' | 'quarterly' | 'annually';
  nextTestDate: Date;
  lastTestDate?: Date;
  lastTestResult?: 'passed' | 'failed' | 'partial';
}

export interface DRContact {
  name: string;
  role: string;
  email: string;
  phone: string;
  slack?: string;
  pagerduty?: string;
}
