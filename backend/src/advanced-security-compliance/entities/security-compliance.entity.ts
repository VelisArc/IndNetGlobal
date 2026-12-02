import {
  Entity,
  PrimaryColumn,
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

export enum ThreatLevel {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum ThreatStatus {
  DETECTED = 'detected',
  ANALYZING = 'analyzing',
  CONTAINED = 'contained',
  MITIGATED = 'mitigated',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  IGNORED = 'ignored',
}

export enum VulnerabilitySeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum ComplianceStandard {
  SOC2 = 'soc2',
  ISO27001 = 'iso27001',
  PCI_DSS = 'pci_dss',
  HIPAA = 'hipaa',
  GDPR = 'gdpr',
  CCPA = 'ccpa',
  NIST = 'nist',
  CIS = 'cis',
  FEDRAMP = 'fedramp',
  CUSTOM = 'custom',
}

export enum AccessLevel {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  SECRET = 'secret',
  TOP_SECRET = 'top_secret',
}

@Entity('security_threats')
@Index(['organizationId', 'status'])
@Index(['threatLevel', 'status'])
@Index(['detectedAt', 'status'])
export class SecurityThreat {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ThreatLevel,
    default: ThreatLevel.MEDIUM,
  })
  threatLevel: ThreatLevel;

  @Column({
    type: 'enum',
    enum: ThreatStatus,
    default: ThreatStatus.DETECTED,
  })
  status: ThreatStatus;

  @Column({ nullable: true })
  threatType: string;

  @Column({ nullable: true })
  source: string;

  @Column({ nullable: true })
  sourceIp: string;

  @Column({ nullable: true })
  targetAsset: string;

  @Column({ type: 'jsonb', nullable: true })
  indicators: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  affectedAssets: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  detectedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  containedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  mitigatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  remediationPlan: string;

  @Column({ type: 'text', nullable: true })
  responseActions: string;

  @Column({ nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => SecurityIncident, (incident) => incident.threat)
  incidents: SecurityIncident[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('security_vulnerabilities')
@Index(['organizationId', 'status'])
@Index(['severity', 'status'])
@Index(['cvssScore', 'severity'])
export class SecurityVulnerability {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: VulnerabilitySeverity,
    default: VulnerabilitySeverity.MEDIUM,
  })
  severity: VulnerabilitySeverity;

  @Column({ type: 'decimal', precision: 3, scale: 1, nullable: true })
  cvssScore: number;

  @Column({ nullable: true })
  cveId: string;

  @Column({ nullable: true })
  cweId: string;

  @Column({ nullable: true })
  affectedComponent: string;

  @Column({ nullable: true })
  affectedVersion: string;

  @Column({ type: 'text', nullable: true })
  remediationGuidance: string;

  @Column({ nullable: true })
  exploitability: string;

  @Column({
    type: 'enum',
    enum: ['open', 'in_progress', 'mitigated', 'resolved', 'wont_fix', 'false_positive'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  discoveredAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  affectedAssets: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('security_incidents')
@Index(['organizationId', 'status'])
@Index(['severity', 'status'])
@Index(['reportedAt', 'status'])
export class SecurityIncident {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: VulnerabilitySeverity,
    default: VulnerabilitySeverity.MEDIUM,
  })
  severity: VulnerabilitySeverity;

  @Column({
    type: 'enum',
    enum: ['open', 'investigating', 'contained', 'eradicated', 'recovered', 'closed'],
    default: 'open',
  })
  status: string;

  @Column({ nullable: true })
  threatId: string;

  @ManyToOne(() => SecurityThreat, { nullable: true })
  @JoinColumn({ name: 'threat_id' })
  threat: SecurityThreat;

  @Column({ type: 'text', nullable: true })
  rootCause: string;

  @Column({ type: 'text', nullable: true })
  impact: string;

  @Column({ type: 'text', nullable: true })
  lessonsLearned: string;

  @Column({ type: 'timestamp', nullable: true })
  reportedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  detectedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  containedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ nullable: true })
  reportedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reported_by' })
  reporter: User;

  @Column({ nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  timeline: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  affectedSystems: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('compliance_frameworks')
@Index(['organizationId', 'standard'], { unique: true })
export class ComplianceFramework {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: ComplianceStandard,
  })
  standard: ComplianceStandard;

  @Column()
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['not_started', 'in_progress', 'implemented', 'audited', 'certified'],
    default: 'not_started',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  controls: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gaps: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  overallScore: number;

  @Column({ type: 'timestamp', nullable: true })
  lastAuditAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextAuditAt: Date;

  @Column({ nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('compliance_controls')
@Index(['frameworkId', 'controlId'], { unique: true })
@Index(['frameworkId', 'status'])
export class ComplianceControl {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  frameworkId: string;

  @ManyToOne(() => ComplianceFramework)
  @JoinColumn({ name: 'framework_id' })
  framework: ComplianceFramework;

  @Column()
  controlId: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['not_implemented', 'planned', 'implemented', 'tested', 'effective'],
    default: 'not_implemented',
  })
  status: string;

  @Column({
    type: 'enum',
    enum: ['manual', 'automated', 'hybrid'],
    default: 'manual',
  })
  implementationType: string;

  @Column({ type: 'text', nullable: true })
  implementationNotes: string;

  @Column({ type: 'timestamp', nullable: true })
  lastTestedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextTestAt: Date;

  @Column({ nullable: true })
  testedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'tested_by' })
  tester: User;

  @Column({ type: 'jsonb', nullable: true })
  testResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>[];

  @Column({ nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('security_policies')
@Index(['organizationId', 'status'])
@Index(['policyType', 'status'])
export class SecurityPolicy {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column()
  policyType: string;

  @Column({
    type: 'enum',
    enum: ['draft', 'active', 'under_review', 'archived'],
    default: 'draft',
  })
  status: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'text', nullable: true })
  enforcementRules: string;

  @Column({
    type: 'enum',
    enum: AccessLevel,
    default: AccessLevel.INTERNAL,
  })
  accessLevel: AccessLevel;

  @Column({ type: 'timestamp', nullable: true })
  effectiveDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  reviewDate: Date;

  @Column({ nullable: true })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ nullable: true })
  approvedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('security_access_reviews')
@Index(['organizationId', 'status'])
@Index(['reviewPeriod', 'status'])
export class SecurityAccessReview {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  title: string;

  @Column()
  reviewPeriod: string;

  @Column({
    type: 'enum',
    enum: ['scheduled', 'in_progress', 'completed', 'expired'],
    default: 'scheduled',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  usersToReview: Record<string, any>[];

  @Column({ type: 'jsonb', nullable: true })
  findings: Record<string, any>[];

  @Column({ type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  dueAt: Date;

  @Column({ nullable: true })
  assignedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to' })
  assignee: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('security_audit_logs')
@Index(['organizationId', 'action'])
@Index(['organizationId', 'userId'])
@Index(['timestamp', 'action'])
export class SecurityAuditLog {
  @PrimaryColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  action: string;

  @Column({ nullable: true })
  resourceType: string;

  @Column({ nullable: true })
  resourceId: string;

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any>;

  @Column({ type: 'timestamp' })
  timestamp: Date;

  @CreateDateColumn()
  createdAt: Date;
}