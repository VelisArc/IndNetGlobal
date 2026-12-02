import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ContractAnalysis } from './contract-analysis.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum ClauseCategory {
  PAYMENT = 'payment',
  DELIVERY = 'delivery',
  PERFORMANCE = 'performance',
  WARRANTY = 'warranty',
  INDEMNIFICATION = 'indemnification',
  LIMITATION_OF_LIABILITY = 'limitation_of_liability',
  TERMINATION = 'termination',
  CONFIDENTIALITY = 'confidentiality',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  FORCE_MAJEURE = 'force_majeure',
  DISPUTE_RESOLUTION = 'dispute_resolution',
  GOVERNING_LAW = 'governing_law',
  INSURANCE = 'insurance',
  COMPLIANCE = 'compliance',
  DATA_PROTECTION = 'data_protection',
  AUDIT_RIGHTS = 'audit_rights',
  CHANGE_CONTROL = 'change_control',
  SLA = 'sla',
  PENALTIES = 'penalties',
  OTHER = 'other',
}

export enum ClauseRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ClauseStandardness {
  STANDARD = 'standard',
  NON_STANDARD = 'non_standard',
  HIGHLY_CUSTOMIZED = 'highly_customized',
  MISSING = 'missing',
}

@Entity('ai_contract_clauses')
@Index(['organization_id', 'category'])
@Index(['organization_id', 'risk_level'])
@Index(['analysis_id', 'category'])
export class ContractClause {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'analysis_id', type: 'uuid' })
  analysis_id: string;

  @ManyToOne(() => ContractAnalysis, (analysis) => analysis.clauses)
  @JoinColumn({ name: 'analysis_id' })
  analysis: ContractAnalysis;

  @Column({ name: 'clause_number', type: 'varchar', length: 50, nullable: true })
  clause_number: string;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'category', type: 'simple-enum', enum: ClauseCategory })
  category: ClauseCategory;

  @Column({ name: 'text', type: 'text' })
  text: string;

  @Column({ name: 'summary', type: 'text', nullable: true })
  summary: string;

  @Column({ name: 'risk_level', type: 'simple-enum', enum: ClauseRiskLevel, default: ClauseRiskLevel.LOW })
  risk_level: ClauseRiskLevel;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ name: 'standardness', type: 'simple-enum', enum: ClauseStandardness, default: ClauseStandardness.STANDARD })
  standardness: ClauseStandardness;

  @Column({ name: 'is_favorable', type: 'boolean', default: true })
  is_favorable: boolean;

  @Column({ name: 'favorability_score', type: 'decimal', precision: 5, scale: 2, default: 50 })
  favorability_score: number;

  @Column({ name: 'key_obligations', type: 'simple-json', default: '[]' })
  key_obligations: any[];

  @Column({ name: 'key_rights', type: 'simple-json', default: '[]' })
  key_rights: any[];

  @Column({ name: 'financial_impact', type: 'simple-json', default: '{}' })
  financial_impact: Record<string, any>;

  @Column({ name: 'compliance_requirements', type: 'simple-json', default: '[]' })
  compliance_requirements: string[];

  @Column({ name: 'deadlines', type: 'simple-json', default: '[]' })
  deadlines: any[];

  @Column({ name: 'conditions', type: 'simple-json', default: '[]' })
  conditions: any[];

  @Column({ name: 'exceptions', type: 'simple-json', default: '[]' })
  exceptions: any[];

  @Column({ name: 'cross_references', type: 'simple-json', default: '[]' })
  cross_references: any[];

  @Column({ name: 'similar_clauses', type: 'simple-json', default: '[]' })
  similar_clauses: any[];

  @Column({ name: 'benchmark_comparison', type: 'simple-json', default: '{}' })
  benchmark_comparison: Record<string, any>;

  @Column({ name: 'recommendations', type: 'simple-json', default: '[]' })
  recommendations: any[];

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}