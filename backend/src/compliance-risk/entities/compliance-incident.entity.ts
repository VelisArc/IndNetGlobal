import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ComplianceControl } from './compliance-control.entity';
import { ComplianceRequirement } from './compliance-requirement.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum IncidentType {
  BREACH = 'breach',
  VIOLATION = 'violation',
  NON_COMPLIANCE = 'non_compliance',
  DATA_BREACH = 'data_breach',
  SECURITY_INCIDENT = 'security_incident',
  PRIVACY_INCIDENT = 'privacy_incident',
  REGULATORY_ACTION = 'regulatory_action',
  WHISTLEBLOWER = 'whistleblower',
  AUDIT_FINDING = 'audit_finding',
  CONTROL_FAILURE = 'control_failure',
  PROCESS_FAILURE = 'process_failure',
  THIRD_PARTY_INCIDENT = 'third_party_incident',
  NEAR_MISS = 'near_miss',
}

export enum IncidentSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFORMATIONAL = 'informational',
}

export enum IncidentStatus {
  REPORTED = 'reported',
  TRIAGED = 'triaged',
  INVESTIGATING = 'investigating',
  CONTAINED = 'contained',
  REMEDIATING = 'remediating',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  ESCALATED = 'escalated',
}

export enum IncidentSource {
  INTERNAL = 'internal',
  EXTERNAL = 'external',
  REGULATOR = 'regulator',
  CUSTOMER = 'customer',
  EMPLOYEE = 'employee',
  AUTOMATED = 'automated',
  AUDIT = 'audit',
  MEDIA = 'media',
  ANONYMOUS = 'anonymous',
}

@Entity('compliance_incidents')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['type', 'status'])
@Index(['reportedAt'])
@Index(['incidentNumber'], { unique: true })
export class ComplianceIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  incidentNumber: string;

  @Column({ type: 'enum', enum: IncidentType })
  type: IncidentType;

  @Column({ type: 'enum', enum: IncidentSeverity })
  severity: IncidentSeverity;

  @Column({ type: 'enum', enum: IncidentStatus, default: IncidentStatus.REPORTED })
  status: IncidentStatus;

  @Column({ type: 'enum', enum: IncidentSource })
  source: IncidentSource;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'timestamp', nullable: true })
  occurredAt: Date;

  @Column({ type: 'timestamp' })
  reportedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  detectedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  affectedAssets: Array<{
    type: 'system' | 'data' | 'process' | 'facility' | 'personnel' | 'third_party';
    identifier: string;
    description: string;
    criticality: 'low' | 'medium' | 'high' | 'critical';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  affectedRegulations: Array<{
    frameworkId: string;
    requirementId: string;
    jurisdiction: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  impact: {
    financial?: number;
    operational?: string;
    reputational?: string;
    legal?: string;
    regulatory?: string;
    customers?: number;
    records?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  timeline: Array<{
    timestamp: Date;
    event: string;
    actorId: string;
    actorName: string;
    details?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  investigation: {
    leadInvestigatorId?: string;
    team?: string[];
    methodology?: string;
    rootCause?: string;
    contributingFactors?: string[];
    evidence?: Array<{
      type: string;
      reference: string;
      collectedAt: Date;
      collectedById: string;
    }>;
    startedAt?: Date;
    completedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  remediation: {
    plan?: string;
    actions?: Array<{
      id: string;
      description: string;
      assigneeId: string;
      dueDate: Date;
      status: 'not_started' | 'in_progress' | 'completed' | 'blocked';
      completedAt?: Date;
      evidence?: string;
    }>;
    targetResolutionDate?: Date;
    actualResolutionDate?: Date;
    verifiedById?: string;
    verifiedAt?: Date;
    effectivenessVerified?: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  notifications: Array<{
    type: 'regulator' | 'customer' | 'partner' | 'employee' | 'public' | 'insurance' | 'board';
    jurisdiction?: string;
    required: boolean;
    sentAt?: Date;
    reference?: string;
    deadline?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  lessonsLearned: {
    summary?: string;
    recommendations?: string[];
    controlImprovements?: string[];
    processImprovements?: string[];
    trainingNeeds?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    cveId?: string;
    cweId?: string;
    regulatoryCaseNumber?: string;
    insuranceClaimNumber?: string;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => ComplianceControl, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'control_id' })
  control: ComplianceControl;

  @Column({ type: 'uuid', nullable: true })
  controlId: string;

  @ManyToOne(() => ComplianceRequirement, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'requirement_id' })
  requirement: ComplianceRequirement;

  @Column({ type: 'uuid', nullable: true })
  requirementId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reporter_id' })
  reporter: User;

  @Column({ type: 'uuid', nullable: true })
  reporterId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}