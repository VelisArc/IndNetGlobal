import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum AlertSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  ACKNOWLEDGED = 'acknowledged',
  TRIAGED = 'triaged',
  ESCALATED = 'escalated',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  SUPPRESSED = 'suppressed',
  CLOSED = 'closed',
}

export enum AlertSource {
  SIEM = 'siem',
  EDR = 'edr',
  NDR = 'ndr',
  CLOUD_SECURITY = 'cloud_security',
  IDENTITY = 'identity',
  APPLICATION = 'application',
  NETWORK = 'network',
  EMAIL = 'email',
  VULNERABILITY = 'vulnerability',
  THREAT_INTEL = 'threat_intel',
  USER_REPORT = 'user_report',
  AUTOMATED = 'automated',
  CUSTOM = 'custom',
}

export enum IncidentStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  CONTAINMENT = 'containment',
  ERADICATION = 'eradication',
  RECOVERY = 'recovery',
  POST_INCIDENT = 'post_incident',
  CLOSED = 'closed',
}

export enum IncidentSeverity {
  SEV1 = 'sev1',
  SEV2 = 'sev2',
  SEV3 = 'sev3',
  SEV4 = 'sev4',
  SEV5 = 'sev5',
}

export enum ThreatActorType {
  NATION_STATE = 'nation_state',
  CYBERCRIMINAL = 'cybercriminal',
  HACKTIVIST = 'hacktivist',
  INSIDER = 'insider',
  SCRIPT_KIDDIE = 'script_kiddie',
  UNKNOWN = 'unknown',
}

export enum MitreTactic {
  RECONNAISSANCE = 'reconnaissance',
  RESOURCE_DEVELOPMENT = 'resource_development',
  INITIAL_ACCESS = 'initial_access',
  EXECUTION = 'execution',
  PERSISTENCE = 'persistence',
  PRIVILEGE_ESCALATION = 'privilege_escalation',
  DEFENSE_EVASION = 'defense_evasion',
  CREDENTIAL_ACCESS = 'credential_access',
  DISCOVERY = 'discovery',
  LATERAL_MOVEMENT = 'lateral_movement',
  COLLECTION = 'collection',
  COMMAND_AND_CONTROL = 'command_and_control',
  EXFILTRATION = 'exfiltration',
  IMPACT = 'impact',
}

export enum PlaybookStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum PlaybookTriggerType {
  ALERT = 'alert',
  INCIDENT = 'incident',
  SCHEDULE = 'schedule',
  MANUAL = 'manual',
  API = 'api',
  WEBHOOK = 'webhook',
}

export enum ActionType {
  BLOCK_IP = 'block_ip',
  ISOLATE_HOST = 'isolate_host',
  QUARANTINE_FILE = 'quarantine_file',
  DISABLE_USER = 'disable_user',
  RESET_PASSWORD = 'reset_password',
  REVOKE_TOKEN = 'revoke_token',
  CREATE_TICKET = 'create_ticket',
  SEND_NOTIFICATION = 'send_notification',
  ENRICHMENT = 'enrichment',
  QUERY_LOGS = 'query_logs',
  SNAPSHOT_VM = 'snapshot_vm',
  COLLECT_EVIDENCE = 'collect_evidence',
  RUN_SCRIPT = 'run_script',
  API_CALL = 'api_call',
  CUSTOM = 'custom',
}

@Entity('soc_alerts')
@Index(['organizationId', 'status', 'severity'])
@Index(['organizationId', 'source', 'createdAt'])
@Index(['organizationId', 'assigneeId'])
@Index(['correlationId'])
@Index(['ruleId'])
export class SocAlertEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'severity', type: 'simple-enum', enum: AlertSeverity })
  severity: AlertSeverity;

  @Column({ name: 'status', type: 'simple-enum', enum: AlertStatus, default: AlertStatus.OPEN })
  status: AlertStatus;

  @Column({ name: 'source', type: 'simple-enum', enum: AlertSource })
  source: AlertSource;

  @Column({ name: 'source_id', length: 255, nullable: true })
  sourceId: string;

  @Column({ name: 'rule_id', length: 255, nullable: true })
  ruleId: string;

  @Column({ name: 'rule_name', length: 255, nullable: true })
  ruleName: string;

  @Column({ name: 'correlation_id', length: 255, nullable: true })
  correlationId: string;

  @Column({ name: 'entities', type: 'simple-json' })
  entities: Array<{
    type: 'ip' | 'domain' | 'url' | 'hash' | 'user' | 'host' | 'account' | 'asset' | 'vulnerability' | 'file' | 'process' | 'registry' | 'certificate' | 'custom';
    value: string;
    metadata?: Record<string, any>;
    riskScore?: number;
  }>;

  @Column({ name: 'mitre_tactics', type: 'simple-json', default: '[]' })
  mitreTactics: MitreTactic[];

  @Column({ name: 'mitre_techniques', type: 'simple-json', default: '[]' })
  mitreTechniques: string[];

  @Column({ name: 'threat_actors', type: 'simple-json', default: '[]' })
  threatActors: Array<{
    name: string;
    type: ThreatActorType;
    confidence: number;
    references?: string[];
  }>;

  @Column({ name: 'indicators', type: 'simple-json', default: '[]' })
  indicators: Array<{
    type: string;
    value: string;
    description?: string;
    tags?: string[];
    confidence?: number;
  }>;

  @Column({ name: 'observables', type: 'simple-json', default: '[]' })
  observables: Array<{
    type: string;
    value: string;
    context?: Record<string, any>;
  }>;

  @Column({ name: 'raw_event', type: 'simple-json', nullable: true })
  rawEvent: Record<string, any>;

  @Column({ name: 'enrichment_data', type: 'simple-json', nullable: true })
  enrichmentData: Record<string, any>;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ name: 'confidence', type: 'decimal', precision: 3, scale: 2, default: 0.5 })
  confidence: number;

  @Column({ name: 'assignee_id', type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ name: 'assigned_at', type: 'timestamp', nullable: true })
  assignedAt: Date;

  @Column({ name: 'acknowledged_at', type: 'timestamp', nullable: true })
  acknowledgedAt: Date;

  @Column({ name: 'acknowledged_by', type: 'uuid', nullable: true })
  acknowledgedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ name: 'triaged_at', type: 'timestamp', nullable: true })
  triagedAt: Date;

  @Column({ name: 'triaged_by', type: 'uuid', nullable: true })
  triagedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triaged_by' })
  triager: User;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolved_by', type: 'uuid', nullable: true })
  resolvedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ name: 'resolution', type: 'text', nullable: true })
  resolution: string;

  @Column({ name: 'resolution_category', length: 100, nullable: true })
  resolutionCategory: string;

  @Column({ name: 'false_positive_reason', type: 'text', nullable: true })
  falsePositiveReason: string;

  @Column({ name: 'suppression_reason', type: 'text', nullable: true })
  suppressionReason: string;

  @Column({ name: 'suppressed_until', type: 'timestamp', nullable: true })
  suppressedUntil: Date;

  @Column({ name: 'escalated_at', type: 'timestamp', nullable: true })
  escalatedAt: Date;

  @Column({ name: 'escalated_to', type: 'uuid', nullable: true })
  escalatedTo: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'escalated_to' })
  escalationTarget: User;

  @Column({ name: 'incident_id', type: 'uuid', nullable: true })
  incidentId: string;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'custom_fields', type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @Column({ name: 'first_seen_at', type: 'timestamp' })
  firstSeenAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamp' })
  lastSeenAt: Date;

  @Column({ name: 'count', type: 'int', default: 1 })
  count: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('soc_incidents')
@Index(['organizationId', 'status', 'severity'])
@Index(['organizationId', 'assigneeId'])
@Index(['organizationId', 'createdAt'])
@Index(['correlationId'])
export class SocIncidentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'title', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'severity', type: 'simple-enum', enum: IncidentSeverity })
  severity: IncidentSeverity;

  @Column({ name: 'status', type: 'simple-enum', enum: IncidentStatus, default: IncidentStatus.OPEN })
  status: IncidentStatus;

  @Column({ name: 'correlation_id', length: 255, nullable: true })
  correlationId: string;

  @Column({ name: 'alert_ids', type: 'simple-json', default: '[]' })
  alertIds: string[];

  @Column({ name: 'entities', type: 'simple-json' })
  entities: Array<{
    type: string;
    value: string;
    role: 'source' | 'target' | 'pivot' | 'indicator' | 'actor' | 'infrastructure';
    metadata?: Record<string, any>;
  }>;

  @Column({ name: 'mitre_tactics', type: 'simple-json', default: '[]' })
  mitreTactics: MitreTactic[];

  @Column({ name: 'mitre_techniques', type: 'simple-json', default: '[]' })
  mitreTechniques: string[];

  @Column({ name: 'threat_actors', type: 'simple-json', default: '[]' })
  threatActors: Array<{
    name: string;
    type: ThreatActorType;
    confidence: number;
    motivation?: string;
    references?: string[];
  }>;

  @Column({ name: 'kill_chain_phases', type: 'simple-json', default: '[]' })
  killChainPhases: Array<{
    phase: string;
    status: 'not_started' | 'in_progress' | 'completed' | 'blocked';
    evidence?: string[];
  }>;

  @Column({ name: 'attack_vector', length: 100, nullable: true })
  attackVector: string;

  @Column({ name: 'initial_access_method', length: 100, nullable: true })
  initialAccessMethod: string;

  @Column({ name: 'impact_assessment', type: 'simple-json', nullable: true })
  impactAssessment: {
    confidentiality: 'none' | 'low' | 'medium' | 'high';
    integrity: 'none' | 'low' | 'medium' | 'high';
    availability: 'none' | 'low' | 'medium' | 'high';
    financialImpactUsd?: number;
    regulatoryImpact?: string[];
    reputationalImpact?: 'none' | 'low' | 'medium' | 'high';
    affectedSystems?: number;
    affectedUsers?: number;
    dataExfiltrated?: boolean;
    dataExfiltratedVolume?: string;
  };

  @Column({ name: 'containment_actions', type: 'simple-json', default: '[]' })
  containmentActions: Array<{
    action: string;
    description: string;
    executedAt: Date;
    executedBy: string;
    status: 'planned' | 'in_progress' | 'completed' | 'failed';
    result?: string;
  }>;

  @Column({ name: 'eradication_actions', type: 'simple-json', default: '[]' })
  eradicationActions: Array<{
    action: string;
    description: string;
    executedAt: Date;
    executedBy: string;
    status: 'planned' | 'in_progress' | 'completed' | 'failed';
    result?: string;
  }>;

  @Column({ name: 'recovery_actions', type: 'simple-json', default: '[]' })
  recoveryActions: Array<{
    action: string;
    description: string;
    executedAt: Date;
    executedBy: string;
    status: 'planned' | 'in_progress' | 'completed' | 'failed';
    result?: string;
  }>;

  @Column({ name: 'timeline', type: 'simple-json', default: '[]' })
  timeline: Array<{
    timestamp: Date;
    event: string;
    actor: string;
    details: Record<string, any>;
    automated: boolean;
  }>;

  @Column({ name: 'evidence', type: 'simple-json', default: '[]' })
  evidence: Array<{
    type: string;
    description: string;
    location: string;
    hash?: string;
    collectedAt: Date;
    collectedBy: string;
    chainOfCustody?: string[];
  }>;

  @Column({ name: 'assignee_id', type: 'uuid', nullable: true })
  assigneeId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User;

  @Column({ name: 'commander_id', type: 'uuid', nullable: true })
  commanderId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'commander_id' })
  commander: User;

  @Column({ name: 'team_members', type: 'simple-json', default: '[]' })
  teamMembers: Array<{
    userId: string;
    role: 'analyst' | 'lead' | 'commander' | 'communications' | 'legal' | 'executive' | 'technical';
    joinedAt: Date;
  }>;

  @Column({ name: 'sla_breached_at', type: 'timestamp', nullable: true })
  slaBreachedAt: Date;

  @Column({ name: 'target_resolution_at', type: 'timestamp', nullable: true })
  targetResolutionAt: Date;

  @Column({ name: 'actual_resolution_at', type: 'timestamp', nullable: true })
  actualResolutionAt: Date;

  @Column({ name: 'closed_at', type: 'timestamp', nullable: true })
  closedAt: Date;

  @Column({ name: 'closed_by', type: 'uuid', nullable: true })
  closedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'closed_by' })
  closer: User;

  @Column({ name: 'root_cause', type: 'text', nullable: true })
  rootCause: string;

  @Column({ name: 'lessons_learned', type: 'text', nullable: true })
  lessonsLearned: string;

  @Column({ name: 'post_incident_report', type: 'text', nullable: true })
  postIncidentReport: string;

  @Column({ name: 'post_incident_report_url', type: 'text', nullable: true })
  postIncidentReportUrl: string;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'custom_fields', type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}

@Entity('soc_playbooks')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'triggerType'])
export class SocPlaybookEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'status', type: 'simple-enum', enum: PlaybookStatus, default: PlaybookStatus.DRAFT })
  status: PlaybookStatus;

  @Column({ name: 'trigger_type', type: 'simple-enum', enum: PlaybookTriggerType })
  triggerType: PlaybookTriggerType;

  @Column({ name: 'trigger_config', type: 'simple-json' })
  triggerConfig: {
    alertFilters?: Record<string, any>;
    incidentFilters?: Record<string, any>;
    scheduleCron?: string;
    webhookPath?: string;
    apiEndpoint?: string;
    manualInputs?: Array<{ name: string; type: string; required: boolean; description: string }>;
  };

  @Column({ name: 'steps', type: 'simple-json' })
  steps: Array<{
    id: string;
    name: string;
    description: string;
    actionType: ActionType;
    actionConfig: Record<string, any>;
    condition?: string;
    dependsOn: string[];
    timeoutSeconds: number;
    retryPolicy?: {
      maxRetries: number;
      backoffSeconds: number;
      retryOn: string[];
    };
    continueOnFailure: boolean;
    rollbackAction?: {
      actionType: ActionType;
      actionConfig: Record<string, any>;
    };
    approvalRequired: boolean;
    approvers?: string[];
  }>;

  @Column({ name: 'variables', type: 'simple-json', default: '{}' })
  variables: Record<string, any>;

  @Column({ name: 'global_timeout_seconds', type: 'int', default: 3600 })
  globalTimeoutSeconds: number;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'version', type: 'int', default: 1 })
  version: number;

  @Column({ name: 'is_template', type: 'boolean', default: false })
  isTemplate: boolean;

  @Column({ name: 'template_id', type: 'uuid', nullable: true })
  templateId: string;

  @Column({ name: 'execution_count', type: 'int', default: 0 })
  executionCount: number;

  @Column({ name: 'success_count', type: 'int', default: 0 })
  successCount: number;

  @Column({ name: 'failure_count', type: 'int', default: 0 })
  failureCount: number;

  @Column({ name: 'avg_execution_time_seconds', type: 'int', default: 0 })
  avgExecutionTimeSeconds: number;

  @Column({ name: 'last_executed_at', type: 'timestamp', nullable: true })
  lastExecutedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ name: 'published_by', type: 'uuid', nullable: true })
  publishedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'published_by' })
  publisher: User;
}

@Entity('soc_playbook_executions')
@Index(['organizationId', 'playbookId', 'status'])
@Index(['organizationId', 'triggeredBy'])
@Index(['correlationId'])
export class SocPlaybookExecutionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'playbook_id', type: 'uuid' })
  playbookId: string;

  @ManyToOne(() => SocPlaybookEntity)
  @JoinColumn({ name: 'playbook_id' })
  playbook: SocPlaybookEntity;

  @Column({ name: 'trigger_type', type: 'simple-enum', enum: PlaybookTriggerType })
  triggerType: PlaybookTriggerType;

  @Column({ name: 'trigger_data', type: 'simple-json' })
  triggerData: Record<string, any>;

  @Column({ name: 'correlation_id', length: 255, nullable: true })
  correlationId: string;

  @Column({ name: 'status', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'current_step_id', length: 255, nullable: true })
  currentStepId: string;

  @Column({ name: 'step_results', type: 'simple-json', default: '{}' })
  stepResults: Record<string, any>;

  @Column({ name: 'variables', type: 'simple-json', default: '{}' })
  variables: Record<string, any>;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'error_step_id', length: 255, nullable: true })
  errorStepId: string;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ name: 'duration_seconds', type: 'int', default: 0 })
  durationSeconds: number;

  @Column({ name: 'triggered_by', type: 'uuid', nullable: true })
  triggeredBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by' })
  triggerUser: User;

  @Column({ name: 'trigger_source', length: 100, nullable: true })
  triggerSource: string;

  @Column({ name: 'alert_id', type: 'uuid', nullable: true })
  alertId: string;

  @Column({ name: 'incident_id', type: 'uuid', nullable: true })
  incidentId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('threat_intelligence_feeds')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class ThreatIntelligenceFeedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'name', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'type', length: 50 })
  type: string;

  @Column({ name: 'url', type: 'text' })
  url: string;

  @Column({ name: 'format', length: 50 })
  format: string;

  @Column({ name: 'auth_config', type: 'simple-json', nullable: true })
  authConfig: {
    type: 'none' | 'api_key' | 'basic' | 'bearer' | 'oauth' | 'certificate';
    credentials?: Record<string, any>;
  };

  @Column({ name: 'schedule_cron', length: 100, default: '0 * * * *' })
  scheduleCron: string;

  @Column({ name: 'status', length: 50, default: 'active' })
  status: string;

  @Column({ name: 'last_fetched_at', type: 'timestamp', nullable: true })
  lastFetchedAt: Date;

  @Column({ name: 'last_success_at', type: 'timestamp', nullable: true })
  lastSuccessAt: Date;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string;

  @Column({ name: 'indicators_count', type: 'int', default: 0 })
  indicatorsCount: number;

  @Column({ name: 'new_indicators_count', type: 'int', default: 0 })
  newIndicatorsCount: number;

  @Column({ name: 'updated_indicators_count', type: 'int', default: 0 })
  updatedIndicatorsCount: number;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'confidence_threshold', type: 'decimal', precision: 3, scale: 2, default: 0.5 })
  confidenceThreshold: number;

  @Column({ name: 'severity_mapping', type: 'simple-json', nullable: true })
  severityMapping: Record<string, string>;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('threat_indicators')
@Index(['organizationId', 'type', 'value'])
@Index(['organizationId', 'severity', 'createdAt'])
@Index(['organizationId', 'expirationDate'])
export class ThreatIndicatorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'feed_id', type: 'uuid', nullable: true })
  feedId: string;

  @ManyToOne(() => ThreatIntelligenceFeedEntity, { nullable: true })
  @JoinColumn({ name: 'feed_id' })
  feed: ThreatIntelligenceFeedEntity;

  @Column({ name: 'type', length: 50 })
  type: string;

  @Column({ name: 'value', type: 'text' })
  value: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'severity', type: 'simple-enum', enum: AlertSeverity })
  severity: AlertSeverity;

  @Column({ name: 'confidence', type: 'decimal', precision: 3, scale: 2, default: 0.5 })
  confidence: number;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'mitre_tactics', type: 'simple-json', default: '[]' })
  mitreTactics: MitreTactic[];

  @Column({ name: 'mitre_techniques', type: 'simple-json', default: '[]' })
  mitreTechniques: string[];

  @Column({ name: 'threat_actors', type: 'simple-json', default: '[]' })
  threatActors: Array<{
    name: string;
    type: ThreatActorType;
    confidence: number;
  }>;

  @Column({ name: 'kill_chain_phases', type: 'simple-json', default: '[]' })
  killChainPhases: string[];

  @Column({ name: 'first_seen_at', type: 'timestamp' })
  firstSeenAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamp' })
  lastSeenAt: Date;

  @Column({ name: 'expiration_date', type: 'timestamp', nullable: true })
  expirationDate: Date;

  @Column({ name: 'source_references', type: 'simple-json', default: '[]' })
  sourceReferences: string[];

  @Column({ name: 'related_indicators', type: 'simple-json', default: '[]' })
  relatedIndicators: Array<{
    type: string;
    value: string;
    relationship: string;
  }>;

  @Column({ name: 'enrichment_data', type: 'simple-json', nullable: true })
  enrichmentData: Record<string, any>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_blocklisted', type: 'boolean', default: false })
  isBlocklisted: boolean;

  @Column({ name: 'blocklist_reason', type: 'text', nullable: true })
  blocklistReason: string;

  @Column({ name: 'blocklisted_at', type: 'timestamp', nullable: true })
  blocklistedAt: Date;

  @Column({ name: 'blocklisted_by', type: 'uuid', nullable: true })
  blocklistedBy: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'blocklisted_by' })
  blocklister: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export const SocEntities = [
  SocAlertEntity,
  SocIncidentEntity,
  SocPlaybookEntity,
  SocPlaybookExecutionEntity,
  ThreatIntelligenceFeedEntity,
  ThreatIndicatorEntity,
];