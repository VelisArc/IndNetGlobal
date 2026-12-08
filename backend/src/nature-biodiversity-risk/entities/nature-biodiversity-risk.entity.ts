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

export enum LeapStep {
  LOCATE = 'locate',
  EVALUATE = 'evaluate',
  ASSESS = 'assess',
  PLAN = 'plan',
}

export enum AssessmentStatus {
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  REVIEWED = 'reviewed',
}

export enum DependencyImpactType {
  DEPENDENCY = 'dependency',
  IMPACT = 'impact',
}

export enum BiomeType {
  FOREST = 'forest',
  GRASSLAND = 'grassland',
  WETLAND = 'wetland',
  FRESHWATER = 'freshwater',
  MARINE = 'marine',
  URBAN = 'urban',
  DESERT = 'desert',
}

export interface EcosystemAsset {
  asset_id: string;
  name: string;
  biome: BiomeType;
  location: string;
  area_hectares?: number;
  condition_score: number;
  condition_trend: 'improving' | 'stable' | 'declining';
}

export interface Dependency {
  dependency_id: string;
  ecosystem_service: string;
  type: DependencyImpactType;
  importance: 'low' | 'medium' | 'high' | 'critical';
  risk_level: 'low' | 'medium' | 'high' | 'critical';
}

export interface Impact {
  impact_id: string;
  driver: string;
  type: DependencyImpactType;
  severity: 'low' | 'medium' | 'high' | 'critical';
  scope: 'local' | 'landscape' | 'regional' | 'global';
}

export interface RiskMetric {
  metric_id: string;
  name: string;
  value: number;
  unit: string;
  threshold: number;
  status: 'pass' | 'warn' | 'fail';
  trend: 'improving' | 'stable' | 'worsening';
}

@Entity('nbr_assessments')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'leap_step'])
@Index(['organization_id', 'assessment_date'])
export class NbrAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 128 })
  assessment_reference: string;

  @Column({ type: 'simple-enum', enum: LeapStep })
  leap_step: LeapStep;

  @Column({ type: 'simple-enum', enum: AssessmentStatus, default: AssessmentStatus.DRAFT })
  status: AssessmentStatus;

  @Column({ length: 255 })
  site_name: string;

  @Column({ length: 128 })
  biome: BiomeType;

  @Column({ type: 'varchar', length: 10, nullable: true })
  country_code: string;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  longitude: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, nullable: true })
  area_hectares: number;

  @Column({ type: 'timestamptz' })
  assessment_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  ecosystem_assets: EcosystemAsset[];

  @Column({ type: 'simple-json', nullable: true })
  dependencies: Dependency[];

  @Column({ type: 'simple-json', nullable: true })
  impacts: Impact[];

  @Column({ type: 'simple-json', nullable: true })
  risk_metrics: RiskMetric[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  nature_risk_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  biodiversity_impact_score: number;

  @Column({ type: 'text', nullable: true })
  key_findings: string;

  @Column({ type: 'simple-json', nullable: true })
  recommended_actions: Array<{ action: string; priority: 'low' | 'medium' | 'high' | 'critical'; owner?: string; due_date?: string }>;

  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ type: 'timestamptz', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  reviewed_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => NbrBiodiversityMetric, (m) => m.assessment)
  metrics: NbrBiodiversityMetric[];
}

@Entity('nbr_biodiversity_metrics')
@Index(['organization_id', 'assessment_id'])
@Index(['organization_id', 'metric_date'])
@Index(['assessment_id', 'metric_name'])
export class NbrBiodiversityMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  assessment_id: string;

  @ManyToOne(() => NbrAssessment, (a) => a.metrics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assessment_id' })
  assessment: NbrAssessment;

  @Column({ length: 128 })
  metric_name: string;

  @Column({ type: 'decimal', precision: 14, scale: 4 })
  value: number;

  @Column({ length: 32 })
  unit: string;

  @Column({ type: 'timestamptz' })
  metric_date: Date;

  @Column({ type: 'text', nullable: true })
  source: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('nbr_risk_register')
@Index(['organization_id', 'risk_level'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'biome'])
export class NbrRiskRegister {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 255 })
  risk_title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 128 })
  biome: BiomeType;

  @Column({ length: 128 })
  risk_driver: string;

  @Column({ length: 32 })
  risk_level: 'low' | 'medium' | 'high' | 'critical';

  @Column({ length: 32 })
  status: 'open' | 'mitigating' | 'mitigated' | 'accepted' | 'closed';

  @Column({ type: 'simple-json', nullable: true })
  affected_assets: string[];

  @Column({ type: 'simple-json', nullable: true })
  mitigation_actions: Array<{ action: string; owner: string; due_date: string; completed: boolean }>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  inherent_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  residual_score: number;

  @Column({ type: 'timestamptz', nullable: true })
  review_date: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
