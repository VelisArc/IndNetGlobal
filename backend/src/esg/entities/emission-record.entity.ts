import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  DATA_QUALITY_LEVELS,
  EMISSION_ACTIVITY_TYPES,
  EMISSION_MODES,
  EMISSION_UNITS,
} from '../esg-emission-factor.util';

export const EMISSION_SCOPES = ['scope1', 'scope2', 'scope3'] as const;
export type EmissionScope = (typeof EMISSION_SCOPES)[number];

export { EMISSION_ACTIVITY_TYPES, EMISSION_MODES, EMISSION_UNITS, DATA_QUALITY_LEVELS };

@Entity('esg_emission_records')
@Check(
  'CHK_esg_emission_scope',
  "scope IN ('scope1','scope2','scope3')",
)
@Check(
  'CHK_esg_emission_activity',
  "activity_type IN ('freight','electricity','fuel','material','business_travel','waste')",
)
@Check(
  'CHK_esg_emission_mode',
  "mode IN ('road','rail','air','sea','electricity','other')",
)
@Check(
  'CHK_esg_emission_unit',
  "activity_unit IN ('kg_km','tonne_km','kwh','litre','tonne','pcs')",
)
@Check(
  'CHK_esg_emission_quality',
  "data_quality IN ('measured','calculated','estimated')",
)
@Check('CHK_esg_emission_value', 'activity_value >= 0')
@Check('CHK_esg_emission_factor', 'emission_factor >= 0')
@Check('CHK_esg_emission_emissions', 'emissions_kgco2e >= 0')
@Index('UQ_esg_emission_record_number', ['organization_id', 'record_number'], {
  unique: true,
})
@Index('IDX_esg_emission_org_recorded', ['organization_id', 'recorded_at'])
export class EmissionRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  record_number: string;

  @Column({ type: 'varchar', length: 16, default: 'scope1' })
  scope: EmissionScope;

  @Column({ length: 40, default: 'freight' })
  activity_type: string;

  @Column({ length: 24, default: 'other' })
  mode: string;

  @Column('decimal', { precision: 16, scale: 4, default: 0 })
  activity_value: number;

  @Column({ length: 16, default: 'tonne_km' })
  activity_unit: string;

  @Column('decimal', { precision: 14, scale: 6, default: 0 })
  emission_factor: number;

  @Column({ length: 60, nullable: true })
  factor_unit: string | null;

  @Column('decimal', { precision: 16, scale: 4, default: 0 })
  emissions_kgco2e: number;

  @Column({ length: 16, default: 'calculated' })
  data_quality: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ nullable: true })
  recorded_at: Date | null;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}