import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { User } from '../../iam/entities/user.entity';
import { ContractClause } from './contract-clause.entity';
import { ContractRisk } from './contract-risk.entity';

export enum ContractAnalysisStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REQUIRES_REVIEW = 'requires_review',
}

export enum ContractType {
  MSA = 'msa',
  SOW = 'sow',
  NDA = 'nda',
  PURCHASE_AGREEMENT = 'purchase_agreement',
  SERVICE_AGREEMENT = 'service_agreement',
  LICENSE_AGREEMENT = 'license_agreement',
  PARTNERSHIP_AGREEMENT = 'partnership_agreement',
  FRAMEWORK_AGREEMENT = 'framework_agreement',
  OTHER = 'other',
}

export enum ContractRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('ai_contract_analyses')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'contract_type'])
export class ContractAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ name: 'contract_reference', type: 'varchar', length: 255 })
  contract_reference: string;

  @Column({ name: 'contract_name', type: 'varchar', length: 255 })
  contract_name: string;

  @Column({ name: 'contract_type', type: 'simple-enum', enum: ContractType })
  contract_type: ContractType;

  @Column({ name: 'status', type: 'simple-enum', enum: ContractAnalysisStatus, default: ContractAnalysisStatus.PENDING })
  status: ContractAnalysisStatus;

  @Column({ name: 'contract_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  contract_value: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ name: 'effective_date', type: Date, nullable: true })
  effective_date: Date;

  @Column({ name: 'expiration_date', type: Date, nullable: true })
  expiration_date: Date;

  @Column({ name: 'auto_renewal', type: 'boolean', default: false })
  auto_renewal: boolean;

  @Column({ name: 'renewal_notice_days', type: 'int', nullable: true })
  renewal_notice_days: number;

  @Column({ name: 'overall_risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_risk_score: number;

  @Column({ name: 'overall_risk_level', type: 'simple-enum', enum: ContractRiskLevel, default: ContractRiskLevel.LOW })
  overall_risk_level: ContractRiskLevel;

  @Column({ name: 'compliance_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  compliance_score: number;

  @Column({ name: 'completeness_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  completeness_score: number;

  @Column({ name: 'clarity_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  clarity_score: number;

  @Column({ name: 'favorability_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  favorability_score: number;

  @Column({ name: 'total_clauses', type: 'int', default: 0 })
  total_clauses: number;

  @Column({ name: 'risky_clauses', type: 'int', default: 0 })
  risky_clauses: number;

  @Column({ name: 'missing_clauses', type: 'int', default: 0 })
  missing_clauses: number;

  @Column({ name: 'non_standard_clauses', type: 'int', default: 0 })
  non_standard_clauses: number;

  @Column({ name: 'key_terms', type: 'simple-json', default: '{}' })
  key_terms: Record<string, any>;

  @Column({ name: 'financial_terms', type: 'simple-json', default: '{}' })
  financial_terms: Record<string, any>;

  @Column({ name: 'performance_obligations', type: 'simple-json', default: '[]' })
  performance_obligations: any[];

  @Column({ name: 'sla_commitments', type: 'simple-json', default: '[]' })
  sla_commitments: any[];

  @Column({ name: 'termination_clauses', type: 'simple-json', default: '[]' })
  termination_clauses: any[];

  @Column({ name: 'liability_limits', type: 'simple-json', default: '{}' })
  liability_limits: Record<string, any>;

  @Column({ name: 'intellectual_property', type: 'simple-json', default: '{}' })
  intellectual_property: Record<string, any>;

  @Column({ name: 'confidentiality', type: 'simple-json', default: '{}' })
  confidentiality: Record<string, any>;

  @Column({ name: 'dispute_resolution', type: 'simple-json', default: '{}' })
  dispute_resolution: Record<string, any>;

  @Column({ name: 'governing_law', type: 'varchar', length: 100, nullable: true })
  governing_law: string;

  @Column({ name: 'jurisdiction', type: 'varchar', length: 100, nullable: true })
  jurisdiction: string;

  @Column({ name: 'extracted_text', type: 'text', nullable: true })
  extracted_text: string;

  @Column({ name: 'document_hash', type: 'varchar', length: 64, nullable: true })
  document_hash: string;

  @Column({ name: 'page_count', type: 'int', default: 0 })
  page_count: number;

  @Column({ name: 'language', type: 'varchar', length: 10, default: 'en' })
  language: string;

  @Column({ name: 'analysis_version', type: 'varchar', length: 20, default: '1.0' })
  analysis_version: string;

  @Column({ name: 'processing_duration_ms', type: 'bigint', default: 0 })
  processing_duration_ms: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message: string;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ name: 'reviewed_at', type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ name: 'review_notes', type: 'text', nullable: true })
  review_notes: string;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @OneToMany(() => ContractClause, (clause) => clause.analysis)
  clauses: ContractClause[];

  @OneToMany(() => ContractRisk, (risk) => risk.analysis)
  risks: ContractRisk[];
}
