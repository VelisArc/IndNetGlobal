import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const WATER_SOURCE = [
  'municipal',
  'groundwater',
  'surface_water',
  'rainwater',
  'recycled',
  'seawater',
  'third_party',
] as const;
export type WaterSource = (typeof WATER_SOURCE)[number];

export const WATER_QUALITY = ['potable', 'non_potable', 'process'] as const;
export type WaterQuality = (typeof WATER_QUALITY)[number];

export interface ReplenishmentProject {
  name: string;
  volume_m3: number;
  location?: string;
  verified: boolean;
  completion_date?: string | null;
}

@Entity('water_withdrawals')
@Index('IDX_water_withdrawals_org_source', ['organization_id', 'source_type'])
@Index('IDX_water_withdrawals_org_facility', ['organization_id', 'facility_name'])
@Index('IDX_water_withdrawals_org_period', ['organization_id', 'period'])
export class WaterWithdrawal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  record_number: string;

  @Column({ length: 160 })
  facility_name: string;

  @Column({ type: 'varchar', length: 24 })
  source_type: WaterSource;

  @Column({ type: 'varchar', length: 16, default: 'non_potable' })
  quality: WaterQuality;

  @Column({ length: 7 })
  period: string;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  withdrawal_m3: number;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  discharge_m3: number;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  recycled_m3: number;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  consumption_m3: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  water_stress_index: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  scarcity_weighted_m3: number;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0 })
  cost_per_m3: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  recycling_rate_pct: number;

  @Column({ type: 'simple-json', default: '[]' })
  replenishment_projects: ReplenishmentProject[];

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ default: false })
  archived: boolean;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
