import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const NATURE_REALM = [
  'land',
  'freshwater',
  'ocean',
  'atmosphere',
] as const;
export type NatureRealm = (typeof NATURE_REALM)[number];

export const TNPD_STATUS = [
  'locate',
  'evaluate',
  'assess',
  'prepare',
  'disclose',
  'archived',
] as const;
export type TnpdStatus = (typeof TNPD_STATUS)[number];

export const NATURE_RISK = ['low', 'moderate', 'high', 'critical'] as const;
export type NatureRisk = (typeof NATURE_RISK)[number];

export interface NatureDependency {
  ecosystem_service: string;
  realm: NatureRealm;
  dependency_level: 'none' | 'low' | 'medium' | 'high' | 'very_high';
  business_impact?: string;
}

export interface NatureImpact {
  driver: string;
  realm: NatureRealm;
  impact_level: 'none' | 'low' | 'medium' | 'high' | 'very_high';
  reversible: boolean;
}

export interface NatureMetric {
  metric_name: string;
  value: number;
  unit: string;
  baseline?: number;
  target?: number;
}

@Entity('nature_risk_assessments')
@Index('IDX_nature_risk_org_realm', ['organization_id', 'primary_realm'])
@Index('IDX_nature_risk_org_status', ['organization_id', 'tnpd_status'])
@Index('IDX_nature_risk_org_risk', ['organization_id', 'overall_risk'])
export class NatureRiskAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  assessment_number: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 16 })
  primary_realm: NatureRealm;

  @Column({ type: 'simple-json', default: '[]' })
  realms_in_scope: NatureRealm[];

  @Column({ type: 'simple-json', default: '[]' })
  dependencies: NatureDependency[];

  @Column({ type: 'simple-json', default: '[]' })
  impacts: NatureImpact[];

  @Column({ type: 'simple-json', default: '[]' })
  metrics: NatureMetric[];

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  dependency_score: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  impact_score: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  overall_risk: NatureRisk;

  @Column({ type: 'varchar', length: 24, default: 'locate' })
  tnpd_status: TnpdStatus;

  @Column({ length: 120, nullable: true })
  location: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  latitude: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  longitude: number | null;

  @Column({ type: 'int', default: 0 })
  key_biodiversity_areas: number;

  @Column({ type: 'int', default: 0 })
  protected_areas: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
