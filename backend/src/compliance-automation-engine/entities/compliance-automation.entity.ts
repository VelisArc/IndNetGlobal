import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum ComplianceFramework {
  ISO_27001 = 'iso_27001',
  ISO_9001 = 'iso_9001',
  SOC_2 = 'soc_2',
  GDPR = 'gdpr',
  HIPAA = 'hipaa',
  PCI_DSS = 'pci_dss',
  SOX = 'sox',
  NIST_CSF = 'nist_csf',
  CIS_CONTROLS = 'cis_controls',
  CUSTOM = 'custom',
}

export enum ComplianceStatus {
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  PARTIAL = 'partial',
  NOT_ASSESSED = 'not_assessed',
  IN_PROGRESS = 'in_progress',
  EXEMPT = 'exempt',
}

export enum ControlStatus {
  IMPLEMENTED = 'implemented',
  PARTIALLY_IMPLEMENTED = 'partially_implemented',
  NOT_IMPLEMENTED = 'not_implemented',
  NOT_APPLICABLE = 'not_applicable',
  PLANNED = 'planned',
}

export enum EvidenceType {
  DOCUMENT = 'document',
  SCREENSHOT = 'screenshot',
  LOG = 'log',
  CONFIGURATION = 'configuration',
  TEST_RESULT = 'test_result',
  INTERVIEW = 'interview',
  OBSERVATION = 'observation',
  AUTOMATED = 'automated',
}

export enum AssessmentType {
  INTERNAL = 'internal',
  EXTERNAL = 'external',
  CONTINUOUS = 'continuous',
  POINT_IN_TIME = 'point_in_time',
  SELF_ASSESSMENT = 'self_assessment',
}

@Entity('cae_compliance_programs')
@Index(['name'], { unique: true })
@Index(['framework', 'status'])
export class ComplianceProgramEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ComplianceFramework,
  })
  framework: ComplianceFramework;

  @Column({ length: 100, nullable: true })
  version: string; // Framework version

  @Column({
    type: 'enum',
    enum: ComplianceStatus,
    default: ComplianceStatus.NOT_ASSESSED,
  })
  status: ComplianceStatus;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    entities: string[]; // Business units, systems, processes
    locations: string[];
    dataTypes: string[];
    exclusions: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: {
    assessmentFrequency: string; // cron expression
    evidenceRetentionDays: number;
    autoEvidenceCollection: boolean;
    continuousMonitoring: boolean;
    riskThreshold: 'low' | 'medium' | 'high' | 'critical';
    notificationChannels: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    team?: string;
    tags?: string[];
    businessContext?: string;
    certificationBody?: string;
    certificationExpiry?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalControls?: number;
    implementedControls?: number;
    partiallyImplementedControls?: number;
    notImplementedControls?: number;
    complianceScore?: number; // 0-100
    lastAssessmentDate?: Date;
    nextAssessmentDate?: Date;
    openFindings?: number;
    criticalFindings?: number;
  };

  @Column({ nullable: true })
  lastAssessmentAt: Date;

  @Column({ nullable: true })
  nextAssessmentAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @OneToMany(() => ComplianceControlEntity, (control) => control.program)
  controls: ComplianceControlEntity[];

  @OneToMany(() => ComplianceAssessmentEntity, (assessment) => assessment.program)
  assessments: ComplianceAssessmentEntity[];

  @OneToMany(() => ComplianceEvidenceEntity, (evidence) => evidence.program)
  evidence: ComplianceEvidenceEntity[];

  @OneToMany(() => ComplianceFindingEntity, (finding) => finding.program)
  findings: ComplianceFindingEntity[];
}

@Entity('cae_compliance_controls')
@Index(['programId', 'controlId'], { unique: true })
@Index(['programId', 'status'])
@Index(['programId', 'category'])
export class ComplianceControlEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'programId' })
  programId: string;

  @Column({ length: 100 })
  controlId: string; // e.g., 'A.5.1', 'CC6.1'

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100, nullable: true })
  category: string;

  @Column({ length: 100, nullable: true })
  subCategory: string;

  @Column({
    type: 'enum',
    enum: ControlStatus,
    default: ControlStatus.NOT_IMPLEMENTED,
  })
  status: ControlStatus;

  @Column({ type: 'jsonb', nullable: true })
  implementation: {
    description: string;
    responsibleParty: string;
    implementationDate?: Date;
    reviewDate?: Date;
    evidenceReferences: string[];
    automationStatus: 'manual' | 'semi_automated' | 'fully_automated';
    automationDetails?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  testing: {
    frequency: 'continuous' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually' | 'ad_hoc';
    testProcedure: string;
    expectedResult: string;
    lastTestedAt?: Date;
    lastTestResult?: 'pass' | 'fail' | 'partial';
    nextTestDue?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  risk: {
    likelihood: 'very_low' | 'low' | 'medium' | 'high' | 'very_high';
    impact: 'negligible' | 'minor' | 'moderate' | 'major' | 'severe';
    riskScore: number; // 1-25
    mitigation?: string;
    residualRisk?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    priority?: 'low' | 'medium' | 'high' | 'critical';
    regulatoryReferences?: string[];
    relatedControls?: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => ComplianceProgramEntity, (program) => program.controls, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'programId' })
  program: ComplianceProgramEntity;

  @OneToMany(() => ComplianceEvidenceEntity, (evidence) => evidence.control)
  evidence: ComplianceEvidenceEntity[];

  @OneToMany(() => ComplianceFindingEntity, (finding) => finding.control)
  findings: ComplianceFindingEntity[];
}

@Entity('cae_compliance_assessments')
@Index(['programId', 'status'])
@Index(['programId', 'type', 'startedAt'])
export class ComplianceAssessmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'programId' })
  programId: string;

  @Column({
    type: 'enum',
    enum: AssessmentType,
  })
  type: AssessmentType;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ['planned', 'in_progress', 'completed', 'cancelled', 'on_hold'],
    default: 'planned',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    controlIds: string[];
    entities: string[];
    samplingMethod?: string;
    sampleSize?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  team: {
    leadAssessor: string;
    assessors: string[];
    reviewers: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    plannedStart: Date;
    plannedEnd: Date;
    actualStart?: Date;
    actualEnd?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  results: {
    totalControls: number;
    testedControls: number;
    passedControls: number;
    failedControls: number;
    partialControls: number;
    notTestedControls: number;
    overallScore: number;
    findingsSummary: {
      critical: number;
      high: number;
      medium: number;
      low: number;
      informational: number;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    methodology?: string;
    standards?: string[];
    tools?: string[];
    notes?: string;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => ComplianceProgramEntity, (program) => program.assessments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'programId' })
  program: ComplianceProgramEntity;

  @OneToMany(() => ComplianceFindingEntity, (finding) => finding.assessment)
  findings: ComplianceFindingEntity[];
}

@Entity('cae_compliance_evidence')
@Index(['programId', 'controlId'])
@Index(['programId', 'type'])
@Index(['collectedAt'])
export class ComplianceEvidenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'programId' })
  programId: string;

  @Column({ name: 'controlId', nullable: true })
  controlId: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: EvidenceType,
  })
  type: EvidenceType;

  @Column({ type: 'jsonb', nullable: true })
  content: {
    filePath?: string;
    fileHash?: string;
    mimeType?: string;
    size?: number;
    textContent?: string;
    metadata?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  collection: {
    method: 'manual' | 'automated' | 'scheduled' | 'api' | 'integration';
    source: string;
    collectorId: string;
    collectorName: string;
    collectedAt: Date;
    validationStatus: 'pending' | 'validated' | 'rejected';
    validatedBy?: string;
    validatedAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    confidentialityLevel?: 'public' | 'internal' | 'confidential' | 'restricted';
    retentionUntil?: Date;
    relatedEvidence?: string[];
  };

  @CreateDateColumn({ name: 'createdAt' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => ComplianceProgramEntity, (program) => program.evidence, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'programId' })
  program: ComplianceProgramEntity;

  @ManyToOne(() => ComplianceControlEntity, (control) => control.evidence, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'controlId' })
  control: ComplianceControlEntity;
}

@Entity('cae_compliance_findings')
@Index(['programId', 'severity'])
@Index(['programId', 'status'])
@Index(['controlId'])
export class ComplianceFindingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'programId' })
  programId: string;

  @Column({ name: 'assessmentId', nullable: true })
  assessmentId: string;

  @Column({ name: 'controlId', nullable: true })
  controlId: string;

  @Column({ length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'enum',
    enum: ['critical', 'high', 'medium', 'low', 'informational'],
  })
  severity: string;

  @Column({
    type: 'enum',
    enum: ['open', 'in_progress', 'resolved', 'closed', 'risk_accepted', 'false_positive'],
    default: 'open',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  remediation: {
    plan: string;
    responsibleParty: string;
    targetDate: Date;
    actualDate?: Date;
    verificationMethod: string;
    verificationEvidence?: string[];
    status: 'not_started' | 'in_progress' | 'completed' | 'verified';
  };

  @Column({ type: 'jsonb', nullable: true })
  riskAcceptance: {
    accepted: boolean;
    acceptedBy?: string;
    acceptedAt?: Date;
    justification?: string;
    expiryDate?: Date;
    compensatingControls?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    cweIds?: string[];
    cvssScore?: number;
    affectedSystems?: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;

  // Relations
  @ManyToOne(() => ComplianceProgramEntity, (program) => program.findings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'programId' })
  program: ComplianceProgramEntity;

  @ManyToOne(() => ComplianceAssessmentEntity, (assessment) => assessment.findings, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assessmentId' })
  assessment: ComplianceAssessmentEntity;

  @ManyToOne(() => ComplianceControlEntity, (control) => control.findings, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'controlId' })
  control: ComplianceControlEntity;
}

@Entity('cae_automated_checks')
@Index(['programId', 'controlId'])
@Index(['status', 'nextRunAt'])
export class AutomatedCheckEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'programId' })
  programId: string;

  @Column({ name: 'controlId' })
  controlId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  checkDefinition: {
    type: 'query' | 'api' | 'script' | 'configuration' | 'log_analysis';
    query?: string;
    apiEndpoint?: string;
    apiMethod?: string;
    script?: string;
    expectedResult: any;
    comparisonOperator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'greater_than' | 'less_than' | 'regex_match';
    parameters?: Record<string, any>;
  };

  @Column({
    type: 'enum',
    enum: ['active', 'paused', 'failed', 'deprecated'],
    default: 'active',
  })
  status: string;

  @Column({ type: 'jsonb', nullable: true })
  schedule: {
    frequency: string; // cron expression
    timezone?: string;
    enabled: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  lastRun: {
    status: 'pass' | 'fail' | 'error';
    executedAt: Date;
    durationMs: number;
    result?: any;
    error?: string;
    evidenceId?: string;
  };

  @Column({ name: 'nextRunAt', nullable: true })
  nextRunAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    owner?: string;
    tags?: string[];
    alertOnFailure?: boolean;
    alertChannels?: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ nullable: true })
  deletedAt: Date;
}