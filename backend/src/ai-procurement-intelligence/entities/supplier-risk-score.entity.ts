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
import { Organization } from '../../iam/entities/organization.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { User } from '../../iam/entities/user.entity';

export enum RiskScoreComponent {
  DELIVERY = 'delivery',
  QUALITY = 'quality',
  FINANCIAL = 'financial',
  COMPLIANCE = 'compliance',
  OPERATIONAL = 'operational',
  REPUTATIONAL = 'reputational',
  GEOPOLITICAL = 'geopolitical',
  CYBERSECURITY = 'cybersecurity',
  ESG = 'esg',
  CONCENTRATION = 'concentration',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RiskTrend {
  IMPROVING = 'improving',
  STABLE = 'stable',
  DETERIORATING = 'deteriorating',
  VOLATILE = 'volatile',
}

@Entity('ai_supplier_risk_scores')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'overall_risk_level'])
@Index(['organization_id', 'calculated_at'])
export class SupplierRiskScore {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'supplier_id', type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ name: 'overall_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_score: number;

  @Column({ name: 'overall_risk_level', type: 'simple-enum', enum: RiskLevel, default: RiskLevel.LOW })
  overall_risk_level: RiskLevel;

  @Column({ name: 'risk_trend', type: 'simple-enum', enum: RiskTrend, default: RiskTrend.STABLE })
  risk_trend: RiskTrend;

  @Column({ name: 'delivery_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  delivery_score: number;

  @Column({ name: 'quality_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  quality_score: number;

  @Column({ name: 'financial_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  financial_score: number;

  @Column({ name: 'compliance_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  compliance_score: number;

  @Column({ name: 'operational_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  operational_score: number;

  @Column({ name: 'reputational_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  reputational_score: number;

  @Column({ name: 'geopolitical_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  geopolitical_score: number;

  @Column({ name: 'cybersecurity_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  cybersecurity_score: number;

  @Column({ name: 'esg_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  esg_score: number;

  @Column({ name: 'concentration_score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  concentration_score: number;

  @Column({ name: 'component_weights', type: 'simple-json', default: '{}' })
  component_weights: Record<string, number>;

  @Column({ name: 'component_details', type: 'simple-json', default: '{}' })
  component_details: Record<string, any>;

  @Column({ name: 'key_risk_factors', type: 'simple-json', default: '[]' })
  key_risk_factors: any[];

  @Column({ name: 'risk_indicators', type: 'simple-json', default: '[]' })
  risk_indicators: any[];

  @Column({ name: 'early_warnings', type: 'simple-json', default: '[]' })
  early_warnings: any[];

  @Column({ name: 'mitigation_recommendations', type: 'simple-json', default: '[]' })
  mitigation_recommendations: any[];

  @Column({ name: 'monitoring_priority', type: 'varchar', length: 20, default: 'standard' })
  monitoring_priority: string;

  @Column({ name: 'review_frequency_days', type: 'int', default: 90 })
  review_frequency_days: number;

  @Column({ name: 'last_incident_date', type: Date, nullable: true })
  last_incident_date: Date;

  @Column({ name: 'incident_count', type: 'int', default: 0 })
  incident_count: number;

  @Column({ name: 'data_sources', type: 'simple-json', default: '[]' })
  data_sources: string[];

  @Column({ name: 'data_freshness_days', type: 'int', default: 0 })
  data_freshness_days: number;

  @Column({ name: 'confidence_level', type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_level: number;

  @Column({ name: 'calculated_by', type: 'uuid', nullable: true })
  calculated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'calculated_by' })
  calculator: User;

  @Column({ name: 'calculated_at', type: Date })
  calculated_at: Date;

  @Column({ name: 'validated_by', type: 'uuid', nullable: true })
  validated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @Column({ name: 'validated_at', type: Date, nullable: true })
  validated_at: Date;

  @Column({ name: 'manual_override', type: 'boolean', default: false })
  manual_override: boolean;

  @Column({ name: 'override_reason', type: 'text', nullable: true })
  override_reason: string;

  @Column({ name: 'override_by', type: 'uuid', nullable: true })
  override_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'override_by' })
  overrider: User;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
