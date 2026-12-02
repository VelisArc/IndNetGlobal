import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CARBON_SCOPE = ['scope_1', 'scope_2', 'scope_3'] as const;
export type CarbonScope = (typeof CARBON_SCOPE)[number];

export const CARBON_CATEGORY = [
  'stationary_combustion',
  'mobile_combustion',
  'fugitive_emissions',
  'purchased_electricity',
  'purchased_heat_steam_cooling',
  'purchased_goods_services',
  'capital_goods',
  'fuel_energy_related',
  'upstream_transportation',
  'waste_generated',
  'business_travel',
  'employee_commuting',
  'upstream_leased_assets',
  'downstream_transportation',
  'processing_of_sold_products',
  'use_of_sold_products',
  'end_of_life_treatment',
  'downstream_leased_assets',
  'franchises',
  'investments',
  'other',
] as const;
export type CarbonCategory = (typeof CARBON_CATEGORY)[number];

export interface CarbonFootprintEntry {
  scope: CarbonScope;
  category: CarbonCategory;
  source_name: string;
  activity_data: number;
  activity_unit: string;
  emission_factor: number;
  emission_factor_unit: string;
  emission_factor_source: string;
  co2e_kg: number;
  calculation_method: string;
  period_start: string;
  period_end: string;
}

export interface CarbonFootprintSummary {
  scope_1_total_kg: number;
  scope_2_total_kg: number;
  scope_3_total_kg: number;
  grand_total_kg: number;
  grand_total_tons: number;
  by_category: Record<string, number>;
  by_scope: Record<string, number>;
}

@Entity('carbon_footprints')
@Check(
  'CHK_carbon_footprints_scope',
  "scope IN ('scope_1','scope_2','scope_3')",
)
@Index('UQ_carbon_footprints_org_period', ['organization_id', 'period_start', 'period_end'], {
  unique: true,
})
@Index('IDX_carbon_footprints_org_period', ['organization_id', 'period_start', 'period_end'])
@Index('IDX_carbon_footprints_org_created', ['organization_id', 'created_at'])
export class CarbonFootprint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: Date })
  period_start: string;

  @Column({ type: Date })
  period_end: string;

  @Column({ type: 'simple-json', default: '[]' })
  entries: CarbonFootprintEntry[];

  @Column({ type: 'simple-json', default: '{}' })
  summary: CarbonFootprintSummary;

  @Column({ default: 0 })
  entry_count: number;

  @Column({ nullable: true })
  calculated_by: string | null;

  @Column({ nullable: true })
  calculated_at: Date | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
