import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ClauseCategory {
  PAYMENT_TERMS = 'payment_terms',
  TERMINATION = 'termination',
  CONFIDENTIALITY = 'confidentiality',
  LIABILITY = 'liability',
  INDEMNIFICATION = 'indemnification',
  WARRANTY = 'warranty',
  IP_OWNERSHIP = 'ip_ownership',
  SLA = 'sla',
  NON_COMPETE = 'non_compete',
  GOVERNING_LAW = 'governing_law',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  FORCE_MAJEURE = 'force_majeure',
  ASSIGNMENT = 'assignment',
  PRICING = 'pricing',
  DELIVERY = 'delivery',
  ACCEPTANCE = 'acceptance',
  AUDIT_RIGHTS = 'audit_rights',
  DATA_PROTECTION = 'data_protection',
}

export enum ClauseRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ClauseStatus {
  DETECTED = 'detected',
  REVIEWED = 'reviewed',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  NEEDS_REVISION = 'needs_revision',
}

export enum ExtractionMethod {
  NLP_RULE_BASED = 'nlp_rule_based',
  REGEX_PATTERN = 'regex_pattern',
  ML_CLASSIFIER = 'ml_classifier',
  MANUAL = 'manual',
}

@Entity('contract_clauses')
@Index(['organization_id', 'contract_id', 'category'])
@Index(['organization_id', 'risk_level', 'status'])
@Index(['organization_id', 'clause_type'])
export class ContractClause {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  contract_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  contract_name: string;

  @Column({ type: 'simple-enum', enum: ClauseCategory })
  category: ClauseCategory;

  @Column({ type: 'varchar', length: 100 })
  clause_type: string;

  @Column({ type: 'text' })
  clause_text: string;

  @Column({ type: 'int' })
  start_position: number;

  @Column({ type: 'int' })
  end_position: number;

  @Column({ type: 'simple-enum', enum: ClauseRiskLevel, default: ClauseRiskLevel.MEDIUM })
  risk_level: ClauseRiskLevel;

  @Column({ type: 'int', default: 0 })
  risk_score: number;

  @Column('simple-json', { nullable: true })
  risk_factors: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ClauseStatus, default: ClauseStatus.DETECTED })
  status: ClauseStatus;

  @Column({ type: 'simple-enum', enum: ExtractionMethod, default: ExtractionMethod.NLP_RULE_BASED })
  extraction_method: ExtractionMethod;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column('simple-json', { nullable: true })
  extracted_entities: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  suggested_revision: string;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('contract_clause_templates')
@Index(['organization_id', 'category', 'is_default'])
@Index(['organization_id', 'is_active'])
export class ContractClauseTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'simple-enum', enum: ClauseCategory })
  category: ClauseCategory;

  @Column({ type: 'varchar', length: 200 })
  template_name: string;

  @Column({ type: 'text' })
  clause_text: string;

  @Column({ type: 'simple-enum', enum: ClauseRiskLevel, default: ClauseRiskLevel.MEDIUM })
  risk_level: ClauseRiskLevel;

  @Column({ type: 'int', default: 0 })
  risk_score: number;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('contract_clause_extraction_jobs')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class ContractClauseExtractionJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 100 })
  contract_id: string;

  @Column({ type: 'varchar', length: 50 })
  status: string;

  @Column({ type: 'int', default: 0 })
  clauses_found: number;

  @Column({ type: 'int', default: 0 })
  clauses_high_risk: number;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;
}
