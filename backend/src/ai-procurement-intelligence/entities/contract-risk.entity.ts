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
import { ContractClause } from './contract-clause.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum RiskCategory {
  FINANCIAL = 'financial',
  OPERATIONAL = 'operational',
  LEGAL = 'legal',
  REPUTATIONAL = 'reputational',
  COMPLIANCE = 'compliance',
  STRATEGIC = 'strategic',
  CYBERSECURITY = 'cybersecurity',
  BUSINESS_CONTINUITY = 'business_continuity',
}

export enum RiskLikelihood {
  RARE = 'rare',
  UNLIKELY = 'unlikely',
  POSSIBLE = 'possible',
  LIKELY = 'likely',
  ALMOST_CERTAIN = 'almost_certain',
}

export enum RiskImpact {
  NEGLIGIBLE = 'negligible',
  MINOR = 'minor',
  MODERATE = 'moderate',
  MAJOR = 'major',
  SEVERE = 'severe',
}

export enum RiskStatus {
  IDENTIFIED = 'identified',
  ASSESSED = 'assessed',
  MITIGATING = 'mitigating',
  MONITORING = 'monitoring',
  ACCEPTED = 'accepted',
  CLOSED = 'closed',
}

@Entity('ai_contract_risks')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'risk_level'])
export class ContractRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'analysis_id', type: 'uuid' })
  analysis_id: string;

  @ManyToOne(() => ContractAnalysis, (analysis) => analysis.risks)
  @JoinColumn({ name: 'analysis_id' })
  analysis: ContractAnalysis;

  @Column({ name: 'clause_id', type: 'uuid', nullable: true })
  clause_id: string;

  @ManyToOne(() => ContractClause)
  @JoinColumn({ name: 'clause_id' })
  clause: ContractClause;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'category', type: 'simple-enum', enum: RiskCategory })
  category: RiskCategory;

  @Column({ name: 'likelihood', type: 'simple-enum', enum: RiskLikelihood })
  likelihood: RiskLikelihood;

  @Column({ name: 'impact', type: 'simple-enum', enum: RiskImpact })
  impact: RiskImpact;

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ name: 'risk_level', type: 'varchar', length: 20 })
  risk_level: string;

  @Column({ name: 'financial_exposure', type: 'decimal', precision: 18, scale: 2, default: 0 })
  financial_exposure: number;

  @Column({ name: 'probability_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  probability_percentage: number;

  @Column({ name: 'status', type: 'simple-enum', enum: RiskStatus, default: RiskStatus.IDENTIFIED })
  status: RiskStatus;

  @Column({ name: 'mitigation_strategy', type: 'text', nullable: true })
  mitigation_strategy: string;

  @Column({ name: 'mitigation_actions', type: 'simple-json', default: '[]' })
  mitigation_actions: any[];

  @Column({ name: 'residual_risk_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  residual_risk_score: number;

  @Column({ name: 'owner', type: 'uuid', nullable: true })
  owner: string;

  @Column({ name: 'target_resolution_date', type: Date, nullable: true })
  target_resolution_date: Date;

  @Column({ name: 'actual_resolution_date', type: Date, nullable: true })
  actual_resolution_date: Date;

  @Column({ name: 'monitoring_frequency', type: 'varchar', length: 50, nullable: true })
  monitoring_frequency: string;

  @Column({ name: 'key_indicators', type: 'simple-json', default: '[]' })
  key_indicators: any[];

  @Column({ name: 'triggers', type: 'simple-json', default: '[]' })
  triggers: any[];

  @Column({ name: 'related_risks', type: 'simple-json', default: '[]' })
  related_risks: string[];

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
