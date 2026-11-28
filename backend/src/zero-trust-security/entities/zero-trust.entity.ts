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

export enum TrustLevel {
  NEVER_TRUST = 'never_trust',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  FULL = 'full',
}

export enum DeviceStatus {
  UNKNOWN = 'unknown',
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  QUARANTINED = 'quarantined',
  BLOCKED = 'blocked',
  RETIRED = 'retired',
}

export enum NetworkZone {
  PUBLIC = 'public',
  DMZ = 'dmz',
  INTERNAL = 'internal',
  RESTRICTED = 'restricted',
  CRITICAL = 'critical',
}

export enum PolicyAction {
  ALLOW = 'allow',
  DENY = 'deny',
  CHALLENGE = 'challenge',
  QUARANTINE = 'quarantine',
  LOG = 'log',
  ALERT = 'alert',
}

export enum ThreatLevel {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AuthenticationMethod {
  PASSWORD = 'password',
  MFA = 'mfa',
  CERTIFICATE = 'certificate',
  BIOMETRIC = 'biometric',
  HARDWARE_KEY = 'hardware_key',
  SSO = 'sso',
  PASSWORDLESS = 'passwordless',
}

@Entity('zts_device')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'userId'])
@Index(['deviceFingerprint'], { unique: true })
@Index(['lastSeenAt'])
export class Device {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ length: 255 })
  deviceName: string;

  @Column({ length: 100 })
  deviceType: string;

  @Column({ length: 100, nullable: true })
  operatingSystem: string;

  @Column({ length: 50, nullable: true })
  osVersion: string;

  @Column({ length: 255, unique: true })
  deviceFingerprint: string;

  @Column({ type: 'jsonb', nullable: true })
  hardwareInfo: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  softwareInventory: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  securityConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  complianceChecks: Record<string, any>;

  @Column({
    type: 'enum',
    enum: DeviceStatus,
    default: DeviceStatus.UNKNOWN,
  })
  status: DeviceStatus;

  @Column({
    type: 'enum',
    enum: TrustLevel,
    default: TrustLevel.NEVER_TRUST,
  })
  trustLevel: TrustLevel;

  @Column({ type: 'int', default: 0 })
  trustScore: number;

  @Column({ type: 'jsonb', nullable: true })
  trustFactors: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskFactors: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  enrolledAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastSeenAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastComplianceCheckAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  quarantinedAt: Date;

  @Column({ type: 'text', nullable: true })
  quarantineReason: string;

  @Column({ type: 'boolean', default: false })
  isManaged: boolean;

  @Column({ type: 'boolean', default: false })
  isEncrypted: boolean;

  @Column({ type: 'boolean', default: false })
  hasEndpointProtection: boolean;

  @Column({ type: 'jsonb', nullable: true })
  certificates: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => DeviceActivity, (a) => a.device)
  activities: DeviceActivity[];

  @OneToMany(() => DeviceCertificate, (c) => c.device)
  certificates_: DeviceCertificate[];
}

@Entity('zts_device_activity')
@Index(['deviceId', 'timestamp'])
@Index(['organizationId', 'timestamp'])
@Index(['activityType', 'timestamp'])
export class DeviceActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  deviceId: string;

  @ManyToOne(() => Device, (d) => d.activities)
  @JoinColumn({ name: 'device_id' })
  device: Device;

  @Column({ length: 100 })
  activityType: string;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  networkContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskIndicators: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;
}

@Entity('zts_device_certificate')
@Index(['deviceId', 'certificateType'])
@Index(['expiresAt'])
export class DeviceCertificate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  deviceId: string;

  @ManyToOne(() => Device, (d) => d.certificates_)
  @JoinColumn({ name: 'device_id' })
  device: Device;

  @Column({ length: 100 })
  certificateType: string;

  @Column({ type: 'text' })
  certificatePem: string;

  @Column({ type: 'text', nullable: true })
  privateKeyPem: string;

  @Column({ type: 'timestamp with time zone' })
  issuedAt: Date;

  @Column({ type: 'timestamp with time zone' })
  expiresAt: Date;

  @Column({ type: 'text', nullable: true })
  issuer: string;

  @Column({ type: 'text', nullable: true })
  subject: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('zts_network_policy')
@Index(['organizationId', 'enabled'])
@Index(['sourceZone', 'destinationZone'])
export class NetworkPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: NetworkZone,
  })
  sourceZone: NetworkZone;

  @Column({ length: 100, nullable: true })
  sourceIpRange: string;

  @Column({
    type: 'enum',
    enum: NetworkZone,
  })
  destinationZone: NetworkZone;

  @Column({ length: 100, nullable: true })
  destinationIpRange: string;

  @Column({ length: 100, nullable: true })
  protocol: string;

  @Column({ length: 100, nullable: true })
  portRange: string;

  @Column({
    type: 'enum',
    enum: PolicyAction,
  })
  action: PolicyAction;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  effectiveFrom: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  effectiveUntil: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_access_policy')
@Index(['organizationId', 'resourceType', 'enabled'])
@Index(['subjectType', 'resourceType'])
export class AccessPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  subjectType: string;

  @Column({ type: 'jsonb', nullable: true })
  subjectAttributes: Record<string, any>;

  @Column({ length: 100 })
  resourceType: string;

  @Column({ type: 'jsonb', nullable: true })
  resourceAttributes: Record<string, any>;

  @Column({ length: 100 })
  action: string;

  @Column({
    type: 'enum',
    enum: PolicyAction,
  })
  effect: PolicyAction;

  @Column({ type: 'jsonb', nullable: true })
  conditions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  obligations: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_authentication_session')
@Index(['organizationId', 'userId', 'status'])
@Index(['sessionToken'], { unique: true })
@Index(['deviceId', 'status'])
@Index(['expiresAt'])
export class AuthenticationSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  deviceId: string;

  @ManyToOne(() => Device, { nullable: true })
  @JoinColumn({ name: 'device_id' })
  device: Device;

  @Column({ length: 255, unique: true })
  sessionToken: string;

  @Column({ length: 255, nullable: true })
  refreshToken: string;

  @Column({
    type: 'enum',
    enum: AuthenticationMethod,
  })
  authMethod: AuthenticationMethod;

  @Column({ type: 'jsonb', nullable: true })
  authContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  mfaDetails: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  deviceContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  networkContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  locationContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  riskAssessment: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  riskScore: number;

  @Column({
    type: 'enum',
    enum: ['active', 'expired', 'revoked', 'terminated'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'timestamp with time zone' })
  issuedAt: Date;

  @Column({ type: 'timestamp with time zone' })
  expiresAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  lastActivityAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  revokedAt: Date;

  @Column({ type: 'text', nullable: true })
  revocationReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_threat_detection')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'threatLevel', 'detectedAt'])
@Index(['sourceEntityType', 'sourceEntityId'])
export class ThreatDetection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  detectionRuleId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ThreatLevel,
  })
  threatLevel: ThreatLevel;

  @Column({ length: 100 })
  sourceEntityType: string;

  @Column({ type: 'uuid' })
  sourceEntityId: string;

  @Column({ type: 'jsonb', nullable: true })
  indicators: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  mitreAttck: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  affectedAssets: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['open', 'investigating', 'contained', 'remediated', 'false_positive', 'closed'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  remediationActions: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @Column({ type: 'timestamp with time zone' })
  detectedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  acknowledgedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledgedById: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  resolvedById: string;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_detection_rule')
@Index(['organizationId', 'enabled'])
@Index(['ruleType', 'enabled'])
export class DetectionRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  ruleType: string;

  @Column({ type: 'jsonb' })
  logic: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  thresholds: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ThreatLevel,
  })
  defaultThreatLevel: ThreatLevel;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'jsonb', nullable: true })
  mitreAttckTags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_data_classification')
@Index(['organizationId', 'classificationLevel'])
export class DataClassification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50 })
  classificationLevel: string;

  @Column({ type: 'jsonb', nullable: true })
  handlingRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retentionPolicy: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  accessControls: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  encryptionRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dlpPatterns: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_data_loss_prevention_incident')
@Index(['organizationId', 'status'])
@Index(['classificationId', 'detectedAt'])
export class DLPIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  classificationId: string;

  @ManyToOne(() => DataClassification, { nullable: true })
  @JoinColumn({ name: 'classification_id' })
  classification: DataClassification;

  @Column({ length: 100 })
  incidentType: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  matchedPatterns: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dataSample: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sourceContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  destinationContext: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  userContext: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['open', 'investigating', 'remediated', 'false_positive', 'closed'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @Column({ type: 'timestamp with time zone' })
  detectedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('zts_security_posture')
@Index(['organizationId', 'assessedAt'])
export class SecurityPosture {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'int' })
  overallScore: number;

  @Column({ type: 'jsonb', nullable: true })
  categoryScores: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  benchmarks: Record<string, any>;

  @Column({ type: 'timestamp with time zone' })
  assessedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  assessedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('zts_zero_trust_architecture')
@Index(['organizationId'], { unique: true })
export class ZeroTrustArchitecture {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  principles: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  implementationStatus: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  components: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  maturityModel: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  roadmap: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gaps: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  investments: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
