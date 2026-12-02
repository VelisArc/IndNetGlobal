import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsObject, IsNumber, IsBoolean } from 'class-validator';

/**
 * Enums referenced by entity decorators are declared up-front: TypeScript does
 * not hoist enum declarations, so a `@Column({ enum: X })` decorator that runs
 * while its class is defined must already see `X` initialised.
 */
export enum EvidenceType {
  LOG = 'log',
  SCREENSHOT = 'screenshot',
  FILE = 'file',
  NETWORK_CAPTURE = 'network_capture',
  MEMORY_DUMP = 'memory_dump',
  DISK_IMAGE = 'disk_image',
  REGISTRY = 'registry',
  CONFIGURATION = 'configuration',
  CUSTOM = 'custom',
}

export enum VulnerabilityStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  REMEDIATED = 'remediated',
  FALSE_POSITIVE = 'false_positive',
  ACCEPTED_RISK = 'accepted_risk',
  DEFERRED = 'deferred',
}

export enum ControlStatus {
  NOT_IMPLEMENTED = 'not_implemented',
  PARTIALLY_IMPLEMENTED = 'partially_implemented',
  IMPLEMENTED = 'implemented',
  NOT_APPLICABLE = 'not_applicable',
}

export enum IncidentStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  CONTAINED = 'contained',
  ERADICATED = 'eradicated',
  RECOVERING = 'recovering',
  CLOSED = 'closed',
}

export enum SecurityEventType {
  LOGIN_SUCCESS = 'login_success',
  LOGIN_FAILURE = 'login_failure',
  LOGOUT = 'logout',
  PASSWORD_CHANGE = 'password_change',
  PASSWORD_RESET = 'password_reset',
  MFA_ENABLED = 'mfa_enabled',
  MFA_DISABLED = 'mfa_disabled',
  MFA_CHALLENGE = 'mfa_challenge',
  ACCOUNT_LOCKED = 'account_locked',
  ACCOUNT_UNLOCKED = 'account_unlocked',
  PERMISSION_CHANGE = 'permission_change',
  ROLE_ASSIGNED = 'role_assigned',
  ROLE_REVOKED = 'role_revoked',
  API_KEY_CREATED = 'api_key_created',
  API_KEY_REVOKED = 'api_key_revoked',
  API_KEY_USED = 'api_key_used',
  DATA_ACCESS = 'data_access',
  DATA_EXPORT = 'data_export',
  DATA_DELETION = 'data_deletion',
  CONFIGURATION_CHANGE = 'configuration_change',
  SECURITY_SETTING_CHANGE = 'security_setting_change',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  BRUTE_FORCE_ATTEMPT = 'brute_force_attempt',
  ANOMALOUS_LOCATION = 'anomalous_location',
  ANOMALOUS_DEVICE = 'anomalous_device',
  PRIVILEGE_ESCALATION = 'privilege_escalation',
  UNAUTHORIZED_ACCESS = 'unauthorized_access',
  MALWARE_DETECTED = 'malware_detected',
  PHISHING_ATTEMPT = 'phishing_attempt',
  DATA_EXFILTRATION = 'data_exfiltration',
  INSIDER_THREAT = 'insider_threat',
  COMPLIANCE_VIOLATION = 'compliance_violation',
  VULNERABILITY_DETECTED = 'vulnerability_detected',
  PATCH_APPLIED = 'patch_applied',
  BACKUP_CREATED = 'backup_created',
  BACKUP_RESTORED = 'backup_restored',
  CUSTOM = 'custom',
}

export enum EventSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum EventStatus {
  NEW = 'new',
  IN_PROGRESS = 'in_progress',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  ESCALATED = 'escalated',
  CLOSED = 'closed',
}

export enum AlertType {
  RULE_BASED = 'rule_based',
  ANOMALY_BASED = 'anomaly_based',
  THREAT_INTEL = 'threat_intel',
  CORRELATION = 'correlation',
  ML_BASED = 'ml_based',
  MANUAL = 'manual',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  SUPPRESSED = 'suppressed',
  CLOSED = 'closed',
}

export enum RuleType {
  THRESHOLD = 'threshold',
  FREQUENCY = 'frequency',
  SEQUENCE = 'sequence',
  CORRELATION = 'correlation',
  ANOMALY = 'anomaly',
  BEHAVIORAL = 'behavioral',
  THREAT_INTEL = 'threat_intel',
  CUSTOM = 'custom',
}

export enum RuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  TESTING = 'testing',
  DEPRECATED = 'deprecated',
}

export enum CaseStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export enum CasePriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
  URGENT = 'urgent',
}

export enum ThreatIntelType {
  IP_REPUTATION = 'ip_reputation',
  DOMAIN_REPUTATION = 'domain_reputation',
  FILE_HASH = 'file_hash',
  URL_REPUTATION = 'url_reputation',
  MALWARE_FAMILY = 'malware_family',
  ACTOR_GROUP = 'actor_group',
  CAMPAIGN = 'campaign',
  VULNERABILITY = 'vulnerability',
  INDICATOR = 'indicator',
}

export enum ThreatIntelSource {
  INTERNAL = 'internal',
  COMMERCIAL = 'commercial',
  OPEN_SOURCE = 'open_source',
  GOVERNMENT = 'government',
  COMMUNITY = 'community',
  CUSTOM = 'custom',
}

export enum AssetType {
  SERVER = 'server',
  WORKSTATION = 'workstation',
  NETWORK_DEVICE = 'network_device',
  DATABASE = 'database',
  APPLICATION = 'application',
  CLOUD_RESOURCE = 'cloud_resource',
  IOT_DEVICE = 'iot_device',
  MOBILE_DEVICE = 'mobile_device',
  USER_ACCOUNT = 'user_account',
  SERVICE_ACCOUNT = 'service_account',
  API_ENDPOINT = 'api_endpoint',
  DATA_STORE = 'data_store',
  CUSTOM = 'custom',
}

export enum AssetCriticality {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum VulnerabilitySeverity {
  NONE = 'none',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('siem_events')
@Index('IDX_siem_events_organization_id_event_type', ['organizationId', 'eventType'])
@Index('IDX_siem_events_organization_id_severity', ['organizationId', 'severity'])
@Index('IDX_siem_events_organization_id_timestamp', ['organizationId', 'timestamp'])
@Index('IDX_siem_events_organization_id_user_id', ['organizationId', 'userId'])
@Index('IDX_siem_events_organization_id_source_ip', ['organizationId', 'sourceIp'])
@Index('IDX_siem_events_organization_id_status', ['organizationId', 'status'])
export class SecurityEventEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty({ enum: SecurityEventType })
  @Column({ type: 'simple-enum', enum: SecurityEventType })
  @IsEnum(SecurityEventType)
  eventType: SecurityEventType;

  @ApiProperty({ enum: EventSeverity })
  @Column({ type: 'simple-enum', enum: EventSeverity, default: EventSeverity.INFO })
  @IsEnum(EventSeverity)
  severity: EventSeverity;

  @ApiProperty({ enum: EventStatus })
  @Column({ type: 'simple-enum', enum: EventStatus, default: EventStatus.NEW })
  @IsEnum(EventStatus)
  status: EventStatus;

  @ApiProperty()
  @Column({ name: 'timestamp', type: Date })
  timestamp: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  sourceIp?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  destinationIp?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  userAgent?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  resourceType?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  rawEvent?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  riskScore: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  assignedToId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  acknowledgedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  acknowledgedById?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedById?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  resolutionNotes?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => AlertEntity, (alert) => alert.event)
  alerts: AlertEntity[];
}

@Entity('siem_alerts')
@Index('IDX_siem_alerts_organization_id_alert_type', ['organizationId', 'alertType'])
@Index('IDX_siem_alerts_organization_id_status', ['organizationId', 'status'])
@Index('IDX_siem_alerts_organization_id_severity', ['organizationId', 'severity'])
@Index('IDX_siem_alerts_organization_id_created_at', ['organizationId', 'createdAt'])
@Index('IDX_siem_alerts_rule_id_status', ['ruleId', 'status'])
export class AlertEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'event_id' })
  eventId: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  ruleId?: string;

  @ApiProperty({ enum: AlertType })
  @Column({ type: 'simple-enum', enum: AlertType })
  @IsEnum(AlertType)
  alertType: AlertType;

  @ApiProperty({ enum: AlertStatus })
  @Column({ type: 'simple-enum', enum: AlertStatus, default: AlertStatus.OPEN })
  @IsEnum(AlertStatus)
  status: AlertStatus;

  @ApiProperty({ enum: EventSeverity })
  @Column({ type: 'simple-enum', enum: EventSeverity })
  @IsEnum(EventSeverity)
  severity: EventSeverity;

  @ApiProperty()
  @Column()
  @IsString()
  title: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  riskScore: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  assignedToId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  acknowledgedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  acknowledgedById?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedById?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  resolutionNotes?: string;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  eventCount: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  firstEventAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastEventAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => SecurityEventEntity, (event) => event.alerts)
  @JoinColumn({ name: 'event_id' })
  event: SecurityEventEntity;

  @OneToMany(() => AlertNoteEntity, (note) => note.alert)
  notes: AlertNoteEntity[];

  @OneToMany(() => AlertTimelineEntity, (timeline) => timeline.alert)
  timeline: AlertTimelineEntity[];
}

@Entity('siem_alert_notes')
@Index('IDX_siem_alert_notes_alert_id_created_at', ['alertId', 'createdAt'])
export class AlertNoteEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'alert_id' })
  alertId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'user_id' })
  userId: string;

  @ApiProperty()
  @Column({ type: 'text' })
  @IsString()
  note: string;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isInternal: boolean;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => AlertEntity, (alert) => alert.notes)
  @JoinColumn({ name: 'alert_id' })
  alert: AlertEntity;
}

@Entity('siem_alert_timeline')
@Index('IDX_siem_alert_timeline_alert_id_timestamp', ['alertId', 'timestamp'])
export class AlertTimelineEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'alert_id' })
  alertId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'user_id' })
  userId: string;

  @ApiProperty()
  @Column()
  @IsString()
  action: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  details?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'timestamp', type: Date })
  timestamp: Date;

  @ManyToOne(() => AlertEntity, (alert) => alert.timeline)
  @JoinColumn({ name: 'alert_id' })
  alert: AlertEntity;
}

@Entity('siem_rules')
@Index('IDX_siem_rules_organization_id_status', ['organizationId', 'status'])
@Index('IDX_siem_rules_organization_id_rule_type', ['organizationId', 'ruleType'])
export class RuleEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: RuleType })
  @Column({ type: 'simple-enum', enum: RuleType })
  @IsEnum(RuleType)
  ruleType: RuleType;

  @ApiProperty({ enum: RuleStatus })
  @Column({ type: 'simple-enum', enum: RuleStatus, default: RuleStatus.ACTIVE })
  @IsEnum(RuleStatus)
  status: RuleStatus;

  @ApiProperty({ enum: EventSeverity })
  @Column({ type: 'simple-enum', enum: EventSeverity })
  @IsEnum(EventSeverity)
  severity: EventSeverity;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  condition: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  actions?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  thresholds?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  schedule?: Record<string, any>;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  triggerCount: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastTriggeredAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  createdById?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => RuleExecutionEntity, (execution) => execution.rule)
  executions: RuleExecutionEntity[];
}

@Entity('siem_rule_executions')
@Index('IDX_siem_rule_executions_rule_id_executed_at', ['ruleId', 'executedAt'])
@Index('IDX_siem_rule_executions_organization_id_executed_at', ['organizationId', 'executedAt'])
export class RuleExecutionEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'rule_id' })
  ruleId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  matchedEvents?: Record<string, any>[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  result?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  error?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'execution_time_ms', type: 'decimal', precision: 10, scale: 4, default: 0 })
  executionTimeMs: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  executedAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => RuleEntity, (rule) => rule.executions)
  @JoinColumn({ name: 'rule_id' })
  rule: RuleEntity;
}

@Entity('siem_cases')
@Index('IDX_siem_cases_organization_id_status', ['organizationId', 'status'])
@Index('IDX_siem_cases_organization_id_priority', ['organizationId', 'priority'])
@Index('IDX_siem_cases_organization_id_assignee_id', ['organizationId', 'assigneeId'])
@Index('IDX_siem_cases_organization_id_created_at', ['organizationId', 'createdAt'])
export class CaseEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  title: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: CaseStatus })
  @Column({ type: 'simple-enum', enum: CaseStatus, default: CaseStatus.OPEN })
  @IsEnum(CaseStatus)
  status: CaseStatus;

  @ApiProperty({ enum: CasePriority })
  @Column({ type: 'simple-enum', enum: CasePriority, default: CasePriority.MEDIUM })
  @IsEnum(CasePriority)
  priority: CasePriority;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  assigneeId?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  relatedAlertIds?: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  relatedEventIds?: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  tags?: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  reporterId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  resolverId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  resolvedAt?: Date;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  resolutionSummary?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  lessonsLearned?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => CaseActivityEntity, (activity) => activity.case)
  activities: CaseActivityEntity[];

  @OneToMany(() => CaseEvidenceEntity, (evidence) => evidence.case)
  evidenceItems: CaseEvidenceEntity[];
}

@Entity('siem_case_activities')
@Index('IDX_siem_case_activities_case_id_created_at', ['caseId', 'createdAt'])
export class CaseActivityEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'case_id' })
  caseId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'user_id' })
  userId: string;

  @ApiProperty()
  @Column()
  @IsString()
  action: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  details?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => CaseEntity, (caseEntity) => caseEntity.activities)
  @JoinColumn({ name: 'case_id' })
  case: CaseEntity;
}

@Entity('siem_case_evidence')
@Index('IDX_siem_case_evidence_case_id_created_at', ['caseId', 'createdAt'])
export class CaseEvidenceEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'case_id' })
  caseId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: EvidenceType })
  @IsEnum(EvidenceType)
  type: EvidenceType;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  content?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  fileUrl?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  fileSize?: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  fileHash?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  collectedById?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  collectedAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => CaseEntity, (caseEntity) => caseEntity.evidenceItems)
  @JoinColumn({ name: 'case_id' })
  case: CaseEntity;
}

@Entity('siem_threat_intel')
@Index('IDX_siem_threat_intel_organization_id_type', ['organizationId', 'type'])
@Index('IDX_siem_threat_intel_organization_id_value', ['organizationId', 'value'])
@Index('IDX_siem_threat_intel_organization_id_source', ['organizationId', 'source'])
@Index('IDX_siem_threat_intel_organization_id_expires_at', ['organizationId', 'expiresAt'])
export class ThreatIntelEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty({ enum: ThreatIntelType })
  @Column({ type: 'simple-enum', enum: ThreatIntelType })
  @IsEnum(ThreatIntelType)
  type: ThreatIntelType;

  @ApiProperty({ enum: ThreatIntelSource })
  @Column({ type: 'simple-enum', enum: ThreatIntelSource })
  @IsEnum(ThreatIntelSource)
  source: ThreatIntelSource;

  @ApiProperty()
  @Column()
  @IsString()
  value: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  tags?: string[];

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: EventSeverity, default: EventSeverity.MEDIUM })
  @IsEnum(EventSeverity)
  severity: EventSeverity;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  confidence?: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  expiresAt?: Date;

  @ApiProperty()
  @Column({ default: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  sourceUrl?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('siem_assets')
@Index('IDX_siem_assets_organization_id_asset_type', ['organizationId', 'assetType'])
@Index('IDX_siem_assets_organization_id_criticality', ['organizationId', 'criticality'])
@Index('IDX_siem_assets_organization_id_identifier', ['organizationId', 'identifier'])
export class AssetEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty({ enum: AssetType })
  @Column({ type: 'simple-enum', enum: AssetType })
  @IsEnum(AssetType)
  assetType: AssetType;

  @ApiProperty({ enum: AssetCriticality })
  @Column({ type: 'simple-enum', enum: AssetCriticality, default: AssetCriticality.MEDIUM })
  @IsEnum(AssetCriticality)
  criticality: AssetCriticality;

  @ApiProperty()
  @Column()
  @IsString()
  identifier: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  ipAddress?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  hostname?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  macAddress?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  ownerId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty()
  @Column({ default: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  riskScore: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastScannedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastSeenAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => VulnerabilityEntity, (vuln) => vuln.asset)
  vulnerabilities: VulnerabilityEntity[];
}

@Entity('siem_vulnerabilities')
@Index('IDX_siem_vulnerabilities_organization_id_asset_id', ['organizationId', 'assetId'])
@Index('IDX_siem_vulnerabilities_organization_id_severity', ['organizationId', 'severity'])
@Index('IDX_siem_vulnerabilities_organization_id_cve_id', ['organizationId', 'cveId'])
@Index('IDX_siem_vulnerabilities_organization_id_status', ['organizationId', 'status'])
export class VulnerabilityEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'asset_id' })
  assetId: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  cveId?: string;

  @ApiProperty()
  @Column()
  @IsString()
  title: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: VulnerabilitySeverity })
  @Column({ type: 'simple-enum', enum: VulnerabilitySeverity })
  @IsEnum(VulnerabilitySeverity)
  severity: VulnerabilitySeverity;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 4, scale: 1, nullable: true })
  @IsOptional()
  @IsNumber()
  cvssScore?: number;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  cvssVector?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  affectedSoftware?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: VulnerabilityStatus, default: VulnerabilityStatus.OPEN })
  @IsEnum(VulnerabilityStatus)
  status: VulnerabilityStatus;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  assignedToId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  discoveredAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  remediatedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  remediatedById?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  remediationNotes?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => AssetEntity, (asset) => asset.vulnerabilities)
  @JoinColumn({ name: 'asset_id' })
  asset: AssetEntity;
}

@Entity('siem_compliance_frameworks')
@Index('IDX_siem_compliance_frameworks_organization_id_name', ['organizationId', 'name'])
export class ComplianceFrameworkEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  requirements?: Record<string, any>;

  @ApiProperty()
  @Column({ default: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ComplianceControlEntity, (control) => control.framework)
  controls: ComplianceControlEntity[];
}

@Entity('siem_compliance_controls')
@Index('IDX_siem_compliance_controls_framework_id_control_id', ['frameworkId', 'controlId'])
@Index('IDX_siem_compliance_controls_organization_id_status', ['organizationId', 'status'])
export class ComplianceControlEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'framework_id' })
  frameworkId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  controlId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  implementationGuidance?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: ControlStatus, default: ControlStatus.NOT_IMPLEMENTED })
  @IsEnum(ControlStatus)
  status: ControlStatus;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  responsiblePartyId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastAssessedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  nextAssessmentAt?: Date;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  evidence?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => ComplianceFrameworkEntity, (framework) => framework.controls)
  @JoinColumn({ name: 'framework_id' })
  framework: ComplianceFrameworkEntity;
}

@Entity('siem_incidents')
@Index('IDX_siem_incidents_organization_id_status', ['organizationId', 'status'])
@Index('IDX_siem_incidents_organization_id_severity', ['organizationId', 'severity'])
@Index('IDX_siem_incidents_organization_id_created_at', ['organizationId', 'createdAt'])
export class IncidentEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  title: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: EventSeverity })
  @Column({ type: 'simple-enum', enum: EventSeverity })
  @IsEnum(EventSeverity)
  severity: EventSeverity;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: IncidentStatus, default: IncidentStatus.OPEN })
  @IsEnum(IncidentStatus)
  status: IncidentStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  affectedAssets?: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  affectedUsers?: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  attackVector?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  indicators?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  assigneeId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  reporterId?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  detectedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  containedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  eradicatedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  recoveredAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  closedAt?: Date;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  rootCause?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  lessonsLearned?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => IncidentTimelineEntity, (timeline) => timeline.incident)
  timeline: IncidentTimelineEntity[];
}

@Entity('siem_incident_timeline')
@Index('IDX_siem_incident_timeline_incident_id_timestamp', ['incidentId', 'timestamp'])
export class IncidentTimelineEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'incident_id' })
  incidentId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'user_id' })
  userId: string;

  @ApiProperty()
  @Column()
  @IsString()
  action: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  details?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ name: 'timestamp', type: Date })
  timestamp: Date;

  @ManyToOne(() => IncidentEntity, (incident) => incident.timeline)
  @JoinColumn({ name: 'incident_id' })
  incident: IncidentEntity;
}

export { IsEnum, IsOptional, IsString, IsObject, IsNumber, IsBoolean } from 'class-validator';
