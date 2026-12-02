import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLD_CHAIN_SHIPMENT_STATUS = [
  'draft',
  'planned',
  'loaded',
  'in_transit',
  'delivered',
  'exception',
  'cancelled',
] as const;
export type ColdChainShipmentStatus = (typeof COLD_CHAIN_SHIPMENT_STATUS)[number];

export const COLD_CHAIN_SHIPMENT_MODE = ['road', 'rail', 'air', 'sea'] as const;
export type ColdChainShipmentMode = (typeof COLD_CHAIN_SHIPMENT_MODE)[number];

/** A temperature-controlled shipment moving through the cold chain. */
@Entity('cold_chain_shipments')
@Check(
  "CHK_cold_chain_shipment_status",
  "status IN ('draft','planned','loaded','in_transit','delivered','exception','cancelled')",
)
@Check(
  "CHK_cold_chain_shipment_mode",
  "mode IN ('road','rail','air','sea')",
)
@Index('UQ_cold_chain_shipment_number', ['organization_id', 'shipment_number'], {
  unique: true,
})
@Index('IDX_cold_chain_shipment_org_status', ['organization_id', 'status'])
@Index('IDX_cold_chain_shipment_asset', ['organization_id', 'asset_id'])
@Index('IDX_cold_chain_shipment_dates', ['planned_start', 'planned_end'])
export class ColdChainShipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  shipment_number: string;

  @Column({ length: 200 })
  shipment_name: string;

  @Column('uuid')
  asset_id: string;

  @Column({ type: 'varchar', length: 20, default: 'road' })
  mode: ColdChainShipmentMode;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ColdChainShipmentStatus;

  @Column({ length: 200, nullable: true })
  origin: string | null;

  @Column({ length: 200, nullable: true })
  destination: string | null;

  @Column({ type: Date, nullable: true })
  planned_start: Date | null;

  @Column({ type: Date, nullable: true })
  planned_end: Date | null;

  @Column({ type: Date, nullable: true })
  actual_start: Date | null;

  @Column({ type: Date, nullable: true })
  actual_end: Date | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  min_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  max_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  target_temperature_c: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0 })
  total_value: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
