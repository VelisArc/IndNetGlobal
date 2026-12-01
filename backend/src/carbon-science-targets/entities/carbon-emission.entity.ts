import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type CarbonScope = 'scope_1' | 'scope_2' | 'scope_3';

export type EmissionCategory =
  | 'stationary_combustion'
  | 'mobile_combustion'
  | 'fugitive_emissions'
  | 'purchased_electricity'
  | 'purchased_heat_steam_cooling'
  | 'purchased_goods_services'
  | 'capital_goods'
  | 'fuel_energy_related'
  | 'upstream_transport'
  | 'downstream_transport'
  | 'waste'
  | 'business_travel'
  | 'employee_commuting'
  | 'use_of_sold_products'
  | 'end_of_life'
  | 'other';

/**
 * A single greenhouse gas emission record, expressed in tonnes of CO2
 * equivalent (tCO2e), tagged by scope and category.
 */
@Entity('carbon_emissions')
@Index(['organization_id', 'scope'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['source_entity_id', 'source_entity_type'])
@Index(['created_at'])
export class CarbonEmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 20 })
  scope: CarbonScope;

  @Column({ length: 60 })
  category: EmissionCategory;

  @Column({ length: 200, nullable: true })
  source: string;

  @Column({ length: 100, nullable: true })
  source_entity_id: string;

  @Column({ length: 40, nullable: true })
  source_entity_type: string;

  @Column('decimal', { precision: 15, scale: 4 })
  activity_data: number;

  @Column({ length: 40, nullable: true })
  activity_unit: string;

  @Column({ length: 100, nullable: true })
  emission_factor_id: string;

  @Column('decimal', { precision: 15, scale: 4 })
  emission_value_tco2e: number;

  @Column({ length: 20, default: 'tCO2e' })
  unit: string;

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  @Column({ type: 'text', nullable: true })
  methodology: string;

  @Column({ type: 'text', nullable: true })
  data_source: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
