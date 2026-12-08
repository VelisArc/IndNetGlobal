import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PCF_STANDARD = [
  'ghg_protocol',
  'iso_14067',
  'pef',
  'pai',
  'ecoinvent',
  'custom',
] as const;
export type PcfStandard = (typeof PCF_STANDARD)[number];

export const PCF_STATUS = [
  'draft',
  'calculating',
  'calculated',
  'verified',
  'published',
  'archived',
] as const;
export type PcfStatus = (typeof PCF_STATUS)[number];

export interface PcfLifeCycleStage {
  stage: 'raw_material' | 'manufacturing' | 'distribution' | 'use_phase' | 'end_of_life';
  emissions_tco2e: number;
  methodology?: string;
  data_quality?: number; // 1-5
}

export interface PcfAllocationRule {
  basis: 'mass' | 'energy' | 'economic' | 'physical' | 'hybrid';
  factor: number;
  description?: string;
}

@Entity('pcf_assessments')
@Index('IDX_pcf_assessments_org_product', ['organization_id', 'product_code'])
@Index('IDX_pcf_assessments_org_status', ['organization_id', 'status'])
@Index('IDX_pcf_assessments_org_standard', ['organization_id', 'standard'])
export class PcfAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  assessment_number: string;

  @Column({ length: 80 })
  product_code: string;

  @Column({ length: 200 })
  product_name: string;

  @Column({ type: 'text', nullable: true })
  product_description: string | null;

  @Column({ type: 'varchar', length: 24 })
  standard: PcfStandard;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: PcfStatus;

  @Column({ type: 'simple-json', default: '[]' })
  life_cycle_stages: PcfLifeCycleStage[];

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0 })
  total_cradle_to_gate_tco2e: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0 })
  total_cradle_to_grave_tco2e: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 1 })
  functional_unit_quantity: number;

  @Column({ length: 40 })
  functional_unit: string;

  @Column({ type: 'simple-json', default: '[]' })
  allocation_rules: PcfAllocationRule[];

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  data_quality_score: number; // 1-5

  @Column({ type: 'date', nullable: true })
  assessment_date: string | null;

  @Column({ type: 'date', nullable: true })
  valid_until: string | null;

  @Column({ length: 120, nullable: true })
  verifier: string | null;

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
