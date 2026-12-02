import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CARBON_SCOPE = [
  'scope_1',
  'scope_2',
  'scope_3',
] as const;
export type CarbonScope = (typeof CARBON_SCOPE)[number];

export const EMISSION_CATEGORY = [
  'energy',
  'transport',
  'waste',
  'supply_chain',
  'business_travel',
  'employee_commuting',
  'water',
  'paper',
] as const;
export type EmissionCategory = (typeof EMISSION_CATEGORY)[number];

export interface EmissionDataPoint {
  period: string;
  date: string;
  scope: CarbonScope;
  category: EmissionCategory;
  activity_data: number;
  activity_unit: string;
  emission_factor: number;
  emission_factor_unit: string;
  emissions_tco2e: number;
  source: string;
  verified: boolean;
}

export interface CarbonReductionTarget {
  target_id: string;
  name: string;
  target_year: number;
  base_year: number;
  base_year_emissions: number;
  target_reduction_percent: number;
  target_emissions: number;
  current_progress: number;
  status: 'on_track' | 'at_risk' | 'off_track' | 'achieved';
}

@Entity('carbon_emissions')
@Index('IDX_carbon_emissions_org_scope', [
  'organization_id',
  'scope',
  'measurement_period',
])
@Index('IDX_carbon_emissions_org_date', [
  'organization_id',
  'measurement_start_date',
  'measurement_end_date',
])
export class CarbonEmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  facility_id: string;

  @Column({ length: 200 })
  facility_name: string;

  @Column({ type: 'varchar', length: 40 })
  scope: CarbonScope;

  @Column({ type: 'varchar', length: 40 })
  category: EmissionCategory;

  @Column({ type: 'simple-json', default: '[]' })
  data_points: EmissionDataPoint[];

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_emissions_tco2e: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scope_1_emissions: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scope_2_emissions: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  scope_3_emissions: number;

  @Column({ type: Date, nullable: true })
  measurement_start_date: string | null;

  @Column({ type: Date, nullable: true })
  measurement_end_date: string | null;

  @Column({ type: 'varchar', length: 60 })
  measurement_period: string;

  @Column({ type: 'simple-json', default: '{}' })
  reduction_targets: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  benchmark_data: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
