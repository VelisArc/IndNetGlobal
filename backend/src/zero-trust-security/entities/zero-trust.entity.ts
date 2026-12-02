import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TrustLevel {
  UNTRUSTED = 'untrusted',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  VERIFIED = 'verified',
}

export enum DeviceStatus {
  UNKNOWN = 'unknown',
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  QUARANTINED = 'quarantined',
  REVOKED = 'revoked',
}

export enum PolicyType {
  ACCESS = 'access',
  DATA = 'data',
  NETWORK = 'network',
  DEVICE = 'device',
  APPLICATION = 'application',
  BEHAVIORAL = 'behavioral',
}

export enum PolicyAction {
  ALLOW = 'allow',
  DENY = 'deny',
  CHALLENGE = 'challenge',
  LOG = 'log',
  QUARANTINE = 'quarantine',
  REQUIRE_MFA = 'require_mfa',
  REQUIRE_DEVICE_TRUST = 'require_device_trust',
  REQUIRE_APPROVAL = 'require_approval',
}

export enum RiskLevel {
  NONE = 'none',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum VerificationType {
  DEVICE_FINGERPRINT = 'device_fingerprint',
  CERTIFICATE = 'certificate',
  TPM = 'tpm',
  BIOMETRIC = 'biometric',
  BEHAVIORAL = 'behavioral',
  LOCATION = 'location',
  NETWORK = 'network',
  APPLICATION = 'application',
}

@Entity('zt_devices')
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'status'])
@Index(['fingerprint'])
export class ZTDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100 })
  platform: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  platformVersion: string;

  @Column({ type: 'varchar', length: 500 })
  fingerprint: string;

  @Column({ type: 'simple-json', nullable: true })
  hardwareInfo: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  softwareInfo: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  securityFeatures: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  certificates: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  tpmInfo: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: DeviceStatus,
    default: DeviceStatus.UNKNOWN,
  })
  status: DeviceStatus;

  @Column({
    type: 'simple-enum',
    enum: TrustLevel,
    default: TrustLevel.UNTRUSTED,
  })
  trustLevel: TrustLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  trustScore: number;

  @Column({ type: 'boolean', default: false })
  isManaged: boolean;

  @Column({ type: 'boolean', default: false })
  isEnrolled: boolean;

  @Column({ type: Date, nullable: true })
  enrolledAt: Date;

  @Column({ type: Date, nullable: true })
  lastSeenAt: Date;

  @Column({ type: Date, nullable: true })
  lastComplianceCheckAt: Date;

  @Column({ type: 'simple-json', nullable: true })
  complianceResults: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  riskFactors: Record<string, any>[];

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ZTDeviceVerification, (verification) => verification.device)
  verifications: ZTDeviceVerification[];

  @OneToMany(() => ZTAccessLog, (log) => log.device)
  accessLogs: ZTAccessLog[];
}

@Entity('zt_device_verifications')
@Index(['deviceId', 'type'])
@Index(['deviceId', 'createdAt'])
export class ZTDeviceVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ZTDevice)
  @JoinColumn({ name: 'device_id' })
  device: ZTDevice;

  @Column({ type: 'uuid' })
  deviceId: string;

  @Column({
    type: 'simple-enum',
    enum: VerificationType,
  })
  type: VerificationType;

  @Column({ type: 'simple-json' })
  verificationData: Record<string, any>;

  @Column({ type: 'boolean' })
  passed: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  score: number;

  @Column({ type: 'text', nullable: true })
  failureReason: string;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('zt_policies')
@Index(['organizationId', 'type'])
@Index(['organizationId', 'isActive'])
@Index(['priority'])
export class ZTPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: PolicyType,
  })
  type: PolicyType;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'simple-json' })
  conditions: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: PolicyAction,
  })
  action: PolicyAction;

  @Column({ type: 'simple-json', nullable: true })
  actionConfig: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', nullable: true })
  scope: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  exceptions: Record<string, any>[];

  @Column({ type: Date, nullable: true })
  effectiveFrom: Date;

  @Column({ type: Date, nullable: true })
  effectiveTo: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ZTPolicyEvaluation, (evaluation) => evaluation.policy)
  evaluations: ZTPolicyEvaluation[];
}

@Entity('zt_policy_evaluations')
@Index(['policyId', 'matched'])
@Index(['organizationId', 'createdAt'])
@Index(['userId', 'createdAt'])
export class ZTPolicyEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ZTPolicy)
  @JoinColumn({ name: 'policy_id' })
  policy: ZTPolicy;

  @Column({ type: 'uuid' })
  policyId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  deviceId: string;

  @Column({ type: 'simple-json' })
  context: Record<string, any>;

  @Column({ type: 'boolean' })
  matched: boolean;

  @Column({
    type: 'simple-enum',
    enum: PolicyAction,
  })
  action: PolicyAction;

  @Column({ type: 'simple-json', nullable: true })
  actionResult: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  evaluationTimeMs: number;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('zt_access_logs')
@Index(['organizationId', 'createdAt'])
@Index(['userId', 'createdAt'])
@Index(['deviceId', 'createdAt'])
@Index(['resource', 'action'])
@Index(['riskLevel'])
export class ZTAccessLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  deviceId: string;

  @Column({ type: 'varchar', length: 255 })
  resource: string;

  @Column({ type: 'varchar', length: 100 })
  action: string;

  @Column({ type: 'simple-json', nullable: true })
  resourceAttributes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  policyEvaluations: Record<string, any>[];

  @Column({
    type: 'simple-enum',
    enum: PolicyAction,
  })
  finalAction: PolicyAction;

  @Column({
    type: 'simple-enum',
    enum: RiskLevel,
    default: RiskLevel.NONE,
  })
  riskLevel: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ type: 'boolean', default: false })
  anomalous: boolean;

  @Column({ type: 'simple-json', nullable: true })
  anomalyDetails: Record<string, any>;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ipAddress: string;

  @Column({ type: 'simple-json', nullable: true })
  geoLocation: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  userAgent: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  correlationId: string;

  @ManyToOne(() => ZTDevice, { nullable: true })
  @JoinColumn({ name: 'device_id' })
  device: ZTDevice;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('zt_risk_assessments')
@Index(['organizationId', 'entityType', 'entityId'])
@Index(['organizationId', 'riskLevel'])
@Index(['createdAt'])
export class ZTRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({
    type: 'simple-enum',
    enum: RiskLevel,
  })
  riskLevel: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  riskScore: number;

  @Column({ type: 'simple-json' })
  factors: Record<string, any>[];

  @Column({ type: 'simple-json', nullable: true })
  recommendations: string[];

  @Column({ type: 'boolean', default: false })
  requiresReview: boolean;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @Column({ type: Date, nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('zt_network_segments')
@Index(['organizationId', 'isActive'])
export class ZTNetworkSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50 })
  cidr: string;

  @Column({ type: 'simple-json', nullable: true })
  tags: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  allowedResources: string[];

  @Column({ type: 'simple-json', nullable: true })
  requiredTrustLevel: TrustLevel;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('zt_application_policies')
@Index(['organizationId', 'applicationId'])
export class ZTApplicationPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  applicationId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  applicationName: string;

  @Column({ type: 'simple-json' })
  allowedActions: string[];

  @Column({ type: 'simple-json', nullable: true })
  requiredTrustLevel: TrustLevel;

  @Column({ type: 'simple-json', nullable: true })
  requiredVerifications: VerificationType[];

  @Column({ type: 'simple-json', nullable: true })
  dataAccessRules: Record<string, any>[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('zt_behavioral_baselines')
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class ZTBehavioralBaseline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ type: 'varchar', length: 100 })
  entityType: string;

  @Column({ type: 'uuid' })
  entityId: string;

  @Column({ type: 'simple-json' })
  baseline: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  deviationThresholds: Record<string, any>;

  @Column({ type: Date })
  lastUpdatedAt: Date;

  @Column({ type: 'int', default: 0 })
  sampleCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('zt_continuous_verification_sessions')
@Index(['organizationId', 'userId', 'status'])
@Index(['sessionToken'])
export class ZTContinuousVerificationSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid', nullable: true })
  deviceId: string;

  @Column({ type: 'varchar', length: 500 })
  sessionToken: string;

  @Column({
    type: 'simple-enum',
    enum: ['active', 'expired', 'revoked', 'challenged'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  verificationResults: Record<string, any>[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  currentTrustScore: number;

  @Column({ type: Date })
  startedAt: Date;

  @Column({ type: Date, nullable: true })
  lastVerifiedAt: Date;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: Date, nullable: true })
  challengedAt: Date;

  @Column({ type: 'simple-json', nullable: true })
  challengeData: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

