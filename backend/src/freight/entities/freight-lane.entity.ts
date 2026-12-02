import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FREIGHT_MODES = ['road', 'rail', 'air', 'sea', 'courier'] as const;
export type FreightMode = (typeof FREIGHT_MODES)[number];

export const FREIGHT_SERVICE_LEVELS = [
  'economy',
  'standard',
  'express',
  'same_day',
] as const;
export type FreightServiceLevel = (typeof FREIGHT_SERVICE_LEVELS)[number];

export const FREIGHT_RATE_BASES = [
  'per_kg',
  'per_cwt',
  'per_cbm',
  'per_km',
  'flat',
] as const;
export type FreightRateBasis = (typeof FREIGHT_RATE_BASES)[number];

export const FREIGHT_SURCHARGE_TYPES = ['fuel', 'infrastructure', 'none'] as const;
export type FreightSurchargeType = (typeof FREIGHT_SURCHARGE_TYPES)[number];

/**
 * A negotiated lane rate card: origin/destination pair + carrier + service
 * level + the rate basis the carrier bills on. Lane cards are the input to the
 * multi-carrier rating engine; they never duplicate the `shipment` module's
 * delivery status tracking;
 */
@Entity('freight_lanes')
@Check(
  'CHK_freight_lane_mode',
  "mode IN ('road','rail','air','sea','courier')",
)
@Check(
  'CHK_freight_lane_service_level',
  "service_level IN ('economy','standard','express','same_day')",
)
@Check(
  'CHK_freight_lane_rate_basis',
  "rate_basis IN ('per_kg','per_cwt','per_cbm','per_km','flat')",
)
@Check(
  'CHK_freight_lane_surcharge_type',
  "surcharge_type IN ('fuel','infrastructure','none')",
)
@Index('IDX_freight_lane_org_lane', [
  'organization_id',
  'origin',
  'destination',
  'carrier_name',
])
@Index('IDX_freight_lane_org_active', ['organization_id', 'is_active', 'mode'])
export class FreightLane {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  origin: string;

  @Column({ length: 200 })
  destination: string;

  @Column({ length: 80, nullable: true })
  origin_state: string | null;

  @Column({ length: 80, nullable: true })
  destination_state: string | null;

  @Column({ type: 'int', default: 0 })
  distance_km: number;

  @Column({ type: 'varchar', length: 20, default: 'road' })
  mode: FreightMode;

  @Column({ length: 200 })
  carrier_name: string;

  @Column({ length: 40, nullable: true })
  carrier_code: string | null;

  @Column({ type: 'varchar', length: 20, default: 'standard' })
  service_level: FreightServiceLevel;

  @Column({ type: 'varchar', length: 20, default: 'per_kg' })
  rate_basis: FreightRateBasis;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  rate: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  min_charge: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  fuel_surcharge_pct: number;

  @Column({ type: 'varchar', length: 20, default: 'none' })
  surcharge_type: FreightSurchargeType;

  @Column({ type: 'int', default: 1 })
  transit_days: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
