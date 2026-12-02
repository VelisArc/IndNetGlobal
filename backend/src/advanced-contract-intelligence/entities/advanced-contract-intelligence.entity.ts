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

export enum AnalysisStatus {
  PENDING = 'pending',
  ANALYZING = 'analyzing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum ClauseType {
  PAYMENT = 'payment',
  DELIVERY = 'delivery',
  QUALITY = 'quality',
  WARRANTY = 'warranty',
  INDEMNITY = 'indemnity',
  LIABILITY = 'liability',
  TERMINATION = 'termination',
  CONFIDENTIALITY = 'confidentiality',
  GOVERNING_LAW = 'governing_law',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  FORCE_MAJEURE = 'force_majeure',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  DATA_PROTECTION = 'data_protection',
  COMPLIANCE = 'compliance',
  INSURANCE = 'insurance',
  AMENDMENT = 'amendment',
  RENEWAL = 'renewal',
  PRICING = 'pricing',
  INVOICING = 'invoicing',
  OTHER = 'other',
}

export enum ClauseRisk {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  NONE = 'none',
}

export enum ObligationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLIED = 'complied',
  BREACHED = 'breached',
  WAIVED = 'waived',
}

export enum GenerationStatus {
  DRAFT = 'draft',
  GENERATING = 'generating',
  REVIEW = 'review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum ComparisonStatus {
  PENDING = 'pending',
  COMPARING = 'comparing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('contract_analyses')
@Index(['organization_id', 'contract_id'], { unique: true })
@Index(['organization_id', 'status'])
export class ContractAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  contract_title: string;

  @Column({ type: 'varchar', length: 30, default: AnalysisStatus.PENDING })
  status: AnalysisStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  overall_risk_score: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  overall_risk_level: string;

  @Column({ type: 'simple-json', nullable: true })
  risk_summary: {
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    topRisks: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  key_terms: {
    parties: string[];
    effectiveDate?: string;
    expiryDate?: string;
    value?: number;
    currency?: string;
    governingLaw?: string;
    renewalTerms?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  insights: Array<{
    type: string;
    severity: string;
    title: string;
    description: string;
    recommendation: string;
  }>;

  @Column({ type: 'int', default: 0 })
  clause_count: number;

  @Column({ type: 'int', default: 0 })
  obligation_count: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  model_version: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence_score: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  requested_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requested_by_id' })
  requested_by: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ContractClause, (clause) => clause.analysis)
  clauses: ContractClause[];
}

@Entity('contract_clauses')
@Index(['organization_id', 'analysis_id'])
@Index(['organization_id', 'clause_type', 'risk_level'])
export class ContractClause {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  analysis_id: string;

  @ManyToOne(() => ContractAnalysis, (analysis) => analysis.clauses)
  @JoinColumn({ name: 'analysis_id' })
  analysis: ContractAnalysis;

  @Column({ type: 'uuid', nullable: true })
  contract_id: string;

  @Column({ type: 'varchar', length: 60 })
  clause_type: ClauseType;

  @Column({ type: 'varchar', length: 500, nullable: true })
  heading: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'varchar', length: 20, default: ClauseRisk.NONE })
  risk_level: ClauseRisk;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'text', nullable: true })
  risk_explanation: string;

  @Column({ type: 'text', nullable: true })
  standard_clause: string;

  @Column({ type: 'text', nullable: true })
  deviation: string;

  @Column({ type: 'simple-json', nullable: true })
  extracted_terms: {
    amounts?: Array<{ value: number; currency: string; context: string }>;
    dates?: Array<{ date: string; context: string }>;
    durations?: Array<{ value: number; unit: string; context: string }>;
    parties?: string[];
    percentages?: Array<{ value: number; context: string }>;
  };

  @Column({ type: 'int', nullable: true })
  position: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('contract_obligations')
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'status', 'due_date'])
export class ContractObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  analysis_id: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  obligor_party: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  obligee_party: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  category: string;

  @Column({ type: Date, nullable: true })
  due_date: Date;

  @Column({ type: 'varchar', length: 20, default: ObligationStatus.PENDING })
  status: ObligationStatus;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  financial_impact: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  currency: string;

  @Column({ type: 'boolean', default: false })
  recurring: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  recurrence_pattern: string;

  @Column({ type: 'uuid', nullable: true })
  assigned_to_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'text', nullable: true })
  completion_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  evidence: Array<{ type: string; reference: string; date: string }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('contract_generation_jobs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class ContractGenerationJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  requirements: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  template_type: string;

  @Column({ type: 'simple-json', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  selected_clauses: string[];

  @Column({ type: 'varchar', length: 20, default: GenerationStatus.DRAFT })
  status: GenerationStatus;

  @Column({ type: 'text', nullable: true })
  generated_content: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  result_contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  model_version: string;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('contract_comparisons')
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'status'])
export class ContractComparison {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  original_content: string;

  @Column({ type: 'text' })
  revised_content: string;

  @Column({ type: 'varchar', length: 20, default: ComparisonStatus.PENDING })
  status: ComparisonStatus;

  @Column({ type: 'simple-json', nullable: true })
  semantic_diff: {
    added: Array<{ clause_type: string; text: string; significance: string }>;
    removed: Array<{ clause_type: string; text: string; significance: string }>;
    modified: Array<{
      clause_type: string;
      original: string;
      revised: string;
      change_type: string;
      significance: string;
    }>;
    unchanged: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  risk_changes: {
    increased: string[];
    decreased: string[];
    net_change: number;
  };

  @Column({ type: 'text', nullable: true })
  summary: string;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clause_library')
@Index(['organization_id', 'clause_type', 'is_active'])
export class ClauseLibrary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 60 })
  clause_type: ClauseType;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'varchar', length: 20, default: ClauseRisk.NONE })
  risk_level: ClauseRisk;

  @Column({ type: 'varchar', length: 100, nullable: true })
  jurisdiction: string;

  @Column({ type: 'simple-json', nullable: true })
  variables: string[];

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  usage_count: number;

  @Column({ type: 'uuid' })
  created_by_id: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export const AdvancedContractIntelligenceEntities = [
  ContractAnalysis,
  ContractClause,
  ContractObligation,
  ContractGenerationJob,
  ContractComparison,
  ClauseLibrary,
];
