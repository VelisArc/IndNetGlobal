import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BIODIVERSITY_BIOME = [
  'tropical_forest',
  'temperate_forest',
  'grassland_savanna',
  'wetland',
  'freshwater',
  'marine_coastal',
  'urban',
  'agricultural',
  'mountain',
  'desert',
  'other',
] as const;
export type BiodiversityBiome = (typeof BIODIVERSITY_BIOME)[number];

export const BIODIVERSITY_STATUS = [
  'screening',
  'assessment',
  'mitigation',
  'monitoring',
  'archived',
] as const;
export type BiodiversityStatus = (typeof BIODIVERSITY_STATUS)[number];

export const BIODIVERSITY_RISK = ['low', 'moderate', 'high', 'critical'] as const;
export type BiodiversityRisk = (typeof BIODIVERSITY_RISK)[number];

export interface BiodiversityImpactFactor {
  factor: string;
  severity: number; // 0-5
  magnitude: number; // 0-5
  likelihood: number; // 0-5
  notes?: string;
}

export interface MitigationMeasure {
  measure: string;
  type: 'avoidance' | 'minimisation' | 'rehabilitation' | 'offset';
  owner?: string;
  target_date?: string | null;
  status: 'planned' | 'in_progress' | 'completed';
}

@Entity('biodiversity_assessments')
@Index('IDX_biodiversity_org_status', ['organization_id', 'status'])
@Index('IDX_biodiversity_org_biome', ['organization_id', 'biome'])
@Index('IDX_biodiversity_org_risk', ['organization_id', 'risk_rating'])
export class BiodiversityAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  assessment_number: string;

  @Column({ length: 200 })
  site_name: string;

  @Column({ length: 120 })
  country: string;

  @Column({ type: 'varchar', length: 24 })
  biome: BiodiversityBiome;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  latitude: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  longitude: number | null;

  @Column({ type: 'boolean', default: false })
  protected_area_overlap: boolean;

  @Column({ type: 'int', default: 0 })
  iucn_redlist_species_count: number;

  @Column({ type: 'int', default: 0 })
  endemic_species_count: number;

  @Column({ type: 'int', default: 0 })
  key_biodiversity_area_overlap_km2: number;

  @Column({ type: 'simple-json', default: '[]' })
  impact_factors: BiodiversityImpactFactor[];

  @Column({ type: 'simple-json', default: '[]' })
  dependencies: string[];

  @Column({ type: 'simple-json', default: '[]' })
  mitigation_measures: MitigationMeasure[];

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  ecosystem_integrity_score: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  impact_score: number;

  @Column({ type: 'varchar', length: 16, default: 'low' })
  risk_rating: BiodiversityRisk;

  @Column({ type: 'varchar', length: 16, default: 'screening' })
  status: BiodiversityStatus;

  @Column({ type: 'date', nullable: true })
  assessment_date: string | null;

  @Column({ type: 'date', nullable: true })
  next_review_date: string | null;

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
