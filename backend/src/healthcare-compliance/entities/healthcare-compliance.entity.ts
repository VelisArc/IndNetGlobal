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
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum HealthcareRegulation {
  HIPAA = 'hipaa',
  HITECH = 'hitech',
  GDPR_HEALTH = 'gdpr_health',
  FDA_21_CFR_PART_11 = 'fda_21_cfr_part_11',
  FDA_21_CFR_PART_820 = 'fda_21_cfr_part_820',
  ISO_13485 = 'iso_13485',
  ISO_27001 = 'iso_27001',
  SOC2_TYPE2 = 'soc2_type2',
  NIST_800_53 = 'nist_800_53',
  NIST_800_171 = 'nist_800_171',
  STATE_PRIVACY_LAWS = 'state_privacy_laws',
  CUSTOM = 'custom',
}

export enum ComplianceStatus {
  NOT_ASSESSED = 'not_assessed',
  IN_PROGRESS = 'in_progress',
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  PARTIALLY_COMPLIANT = 'partially_compliant',
  EXEMPT = 'exempt',
  WAIVED = 'waived',
}

export enum RiskLevel {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum DataClassification {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
  PHI = 'phi',
  PII = 'pii',
  PCI = 'pci',
}

@Entity('healthcare_compliance_programs')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
export class HealthcareComplianceProgram {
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

  @Column({ type: 'enum', enum: HealthcareRegulation, array: true })
  regulations: HealthcareRegulation[];

  @Column({ type: 'enum', enum: ComplianceStatus, default: ComplianceStatus.NOT_ASSESSED })
  status: ComplianceStatus;

  @Column({ type: 'jsonb', nullable: true })
  scope: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  organizationalContext: Record<string, any>;

  @Column({ type: Date, nullable: true })
  assessmentDate: Date;

  @Column({ type: Date, nullable: true })
  nextAssessmentDate: Date;

  @Column({ type: 'uuid', nullable: true })
  assessedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assessed_by_id' })
  assessedBy: User;

  @Column({ type: 'jsonb', nullable: true })
  assessmentResults: Record<string, any>;

  @Column({ type: 'float', default: 0 })
  overallScore: number;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => HealthcareComplianceControl, (control) => control.program)
  controls: HealthcareComplianceControl[];

  @OneToMany(() => HealthcareRiskAssessment, (risk) => risk.program)
  riskAssessments: HealthcareRiskAssessment[];

  @OneToMany(() => HealthcareIncident, (incident) => incident.program)
  incidents: HealthcareIncident[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_compliance_controls')
@Index(['programId', 'controlId'], { unique: true })
@Index(['programId', 'status'])
@Index(['regulation', 'status'])
export class HealthcareComplianceControl {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => HealthcareComplianceProgram, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'program_id' })
  program: HealthcareComplianceProgram;

  @Column({ length: 100 })
  controlId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: HealthcareRegulation })
  regulation: HealthcareRegulation;

  @Column({ length: 100, nullable: true })
  regulationSection: string;

  @Column({ type: 'enum', enum: ComplianceStatus, default: ComplianceStatus.NOT_ASSESSED })
  status: ComplianceStatus;

  @Column({ type: 'enum', enum: RiskLevel, default: RiskLevel.MEDIUM })
  riskLevel: RiskLevel;

  @Column({ type: 'jsonb', nullable: true })
  implementationGuidance: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  testingProcedure: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidenceRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  automatedChecks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  responsibleParties: string[];

  @Column({ type: Date, nullable: true })
  lastTestedAt: Date;

  @Column({ type: Date, nullable: true })
  nextTestDueAt: Date;

  @Column({ type: 'uuid', nullable: true })
  testedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'tested_by_id' })
  testedBy: User;

  @Column({ type: 'jsonb', nullable: true })
  testResults: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  remediationPlan: Record<string, any>;

  @Column({ type: Date, nullable: true })
  remediationDueAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @OneToMany(() => HealthcareComplianceEvidence, (evidence) => evidence.control)
  evidence: HealthcareComplianceEvidence[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_compliance_evidence')
@Index(['controlId', 'status'])
export class HealthcareComplianceEvidence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  controlId: string;

  @ManyToOne(() => HealthcareComplianceControl, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'control_id' })
  control: HealthcareComplianceControl;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['document', 'screenshot', 'log', 'configuration', 'test_result', 'policy', 'procedure', 'training_record', 'audit_report', 'other'] })
  evidenceType: string;

  @Column({ type: 'text', nullable: true })
  filePath: string;

  @Column({ type: 'text', nullable: true })
  externalUrl: string;

  @Column({ type: 'enum', enum: ['draft', 'submitted', 'approved', 'rejected', 'expired'], default: 'draft' })
  status: string;

  @Column({ type: Date, nullable: true })
  collectedAt: Date;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: 'uuid', nullable: true })
  collectedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'collected_by_id' })
  collectedBy: User;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User;

  @Column({ type: Date, nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_risk_assessments')
@Index(['programId', 'status'])
@Index(['riskLevel', 'status'])
export class HealthcareRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => HealthcareComplianceProgram, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'program_id' })
  program: HealthcareComplianceProgram;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: RiskLevel })
  riskLevel: RiskLevel;

  @Column({ type: 'enum', enum: ['identified', 'analyzed', 'evaluated', 'treated', 'monitored', 'closed'], default: 'identified' })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  asset: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  threat: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  vulnerability: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  existingControls: Record<string, any>;

  @Column({ type: 'float', nullable: true })
  likelihood: number;

  @Column({ type: 'float', nullable: true })
  impact: number;

  @Column({ type: 'float', nullable: true })
  riskScore: number;

  @Column({ type: 'jsonb', nullable: true })
  treatmentPlan: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  residualRisk: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: Date, nullable: true })
  reviewDate: Date;

  @Column({ type: Date, nullable: true })
  nextReviewDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_incidents')
@Index(['programId', 'status'])
@Index(['severity', 'status'])
@Index(['incidentType', 'status'])
export class HealthcareIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => HealthcareComplianceProgram, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'program_id' })
  program: HealthcareComplianceProgram;

  @Column({ length: 100 })
  incidentNumber: string;

  @Column({ type: 'enum', enum: ['privacy_breach', 'security_incident', 'data_loss', 'unauthorized_access', 'system_failure', 'compliance_violation', 'other'] })
  incidentType: string;

  @Column({ type: 'enum', enum: ['critical', 'high', 'medium', 'low'], default: 'medium' })
  severity: string;

  @Column({ type: 'enum', enum: ['reported', 'investigating', 'contained', 'resolved', 'closed'], default: 'reported' })
  status: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  affectedSystems: string[];

  @Column({ type: 'jsonb', nullable: true })
  affectedData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  affectedIndividuals: number;

  @Column({ type: 'jsonb', nullable: true })
  rootCause: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  containmentActions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  remediationActions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  notificationsSent: Record<string, any>;

  @Column({ type: 'timestamp with time zone', nullable: true })
  detectedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  reportedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  containedAt: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  reportedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reported_by_id' })
  reportedBy: User;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo: User;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_data_inventory')
@Index(['organizationId', 'dataClassification'])
@Index(['organizationId', 'systemName'])
export class HealthcareDataInventory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  dataElementName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataClassification })
  dataClassification: DataClassification;

  @Column({ length: 255 })
  systemName: string;

  @Column({ type: 'text', nullable: true })
  systemDescription: string;

  @Column({ type: 'jsonb', nullable: true })
  dataFlow: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  storageLocations: string[];

  @Column({ type: 'jsonb', nullable: true })
  accessControls: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  encryptionStatus: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  retentionPeriod: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  disposalMethod: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  businessPurpose: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  legalBasis: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sharingAgreements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_business_associate_agreements')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'baaType'])
export class HealthcareBusinessAssociateAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  vendorName: string;

  @Column({ type: 'text', nullable: true })
  vendorDescription: string;

  @Column({ type: 'enum', enum: ['baa', 'subcontractor_baa', 'data_use_agreement', 'other'] })
  baaType: string;

  @Column({ type: 'enum', enum: ['draft', 'active', 'expired', 'terminated'], default: 'draft' })
  status: string;

  @Column({ type: 'text', nullable: true })
  agreementText: string;

  @Column({ type: 'text', nullable: true })
  filePath: string;

  @Column({ type: Date, nullable: true })
  effectiveDate: Date;

  @Column({ type: Date, nullable: true })
  expirationDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  permittedUses: string[];

  @Column({ type: 'jsonb', nullable: true })
  prohibitedUses: string[];

  @Column({ type: 'jsonb', nullable: true })
  safeguardsRequired: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  breachNotificationRequirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  terminationProvisions: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User;

  @Column({ type: Date, nullable: true })
  reviewedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_training_records')
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'trainingType'])
@Index(['organizationId', 'status'])
export class HealthcareTrainingRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: ['hipaa_privacy', 'hipaa_security', 'hitech', 'phishing_awareness', 'incident_response', 'role_based', 'custom'] })
  trainingType: string;

  @Column({ length: 255 })
  trainingName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ['assigned', 'in_progress', 'completed', 'expired', 'waived'], default: 'assigned' })
  status: string;

  @Column({ type: Date, nullable: true })
  assignedDate: Date;

  @Column({ type: Date, nullable: true })
  dueDate: Date;

  @Column({ type: Date, nullable: true })
  completedDate: Date;

  @Column({ type: 'int', nullable: true })
  score: number;

  @Column({ type: 'jsonb', nullable: true })
  content: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('healthcare_audit_logs')
@Index(['organizationId', 'eventType'])
@Index(['organizationId', 'userId'])
@Index(['organizationId', 'timestamp'])
export class HealthcareAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 100 })
  eventType: string;

  @Column({ type: 'text', nullable: true })
  eventDescription: string;

  @Column({ type: 'jsonb', nullable: true })
  resource: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  action: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  outcome: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  phiAccessed: boolean;

  @Column({ type: 'jsonb', nullable: true })
  ipAddress: string;

  @Column({ type: 'jsonb', nullable: true })
  userAgent: string;

  @Column({ type: 'timestamp with time zone' })
  timestamp: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
