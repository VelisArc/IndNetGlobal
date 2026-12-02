import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const FREIGHT_RATE_BASES = [
  'per_kg',
  'per_shipment',
  'per_cbm',
  'per_pallet',
  'per_km',
] as const;
export type FreightRateBasis = (typeof FREIGHT_RATE_BASES)[number];

export const CHARGE_HEADS = [
  'freight',
  'fuel_surcharge',
  'docket_charge',
  'oda_charge',
  'handling',
  'insurance',
  'detention',
  'over_dimensional',
  'other',
] as const;
export type ChargeHead = (typeof CHARGE_HEADS)[number];

/** Contracted rate card line used to quote freight before tendering. */
@Entity('freight_rates')
@Check(
  'CHK_freight_rate_basis',
  "rate_basis IN ('per_kg','per_shipment','per_cbm','per_pallet','per_km')",
)
@Check('CHK_freight_rate_min', 'min_charge >= 0')
@Index('UQ_freight_rate_lane', ['organization_id', 'carrier_id', 'origin_pin', 'destination_pin'], {
  unique: true,
})
export class FreightRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  carrier_id: string;

  @Column({ length: 200, default: '' })
  carrier_name: string;

  @Column({ length: 20, default: '' })
  origin_pin: string;

  @Column({ length: 200, default: '' })
  origin_city: string;

  @Column({ length: 20, default: '' })
  destination_pin: string;

  @Column({ length: 200, default: '' })
  destination_city: string;

  @Column({ length: 20, default: 'road' })
  mode: string;

  @Column({ type: 'varchar', length: 20, default: 'per_kg' })
  rate_basis: FreightRateBasis;

  @Column('decimal', { precision: 12, scale: 2, default: 0 })
  rate: number;

  @Column('decimal', { precision: 12, scale: 2, default: 0 })
  min_charge: number;

  @Column('decimal', { precision: 12, scale: 2, default: 0 })
  fuel_surcharge_pct: number;

  @Column({ type: 'int', default: 0 })
  transit_days: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;
}