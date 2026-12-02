import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLD_CHAIN_TEMP_SOURCE = [
  'sensor',
  'manual',
  'gateway',
  'api',
] as const;
export type ColdChainTempSource = (typeof COLD_CHAIN_TEMP_SOURCE)[number];

/** A temperature reading recorded for a cold chain shipment or asset. */
@Entity('cold_chain_temperature_logs')
@Check(
  "CHK_cold_chain_temp_source",
  "source IN ('sensor','manual','gateway','api')",
)
@Index('IDX_cold_chain_temp_org_asset', ['organization_id', 'asset_id', 'recorded_at'])
@Index('IDX_cold_chain_temp_org_shipment', ['organization_id', 'shipment_id', 'recorded_at'])
@Index('IDX_cold_chain_temp_recorded_at', ['recorded_at'])
@Index('IDX_cold_chain_temp_excursion', ['organization_id', 'is_excursion', 'recorded_at'])
export class ColdChainTemperatureLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid', { nullable: true })
  asset_id: string | null;

  @Column('uuid', { nullable: true })
  shipment_id: string | null;

  @Column({ type: 'varchar', length: 16, default: 'sensor' })
  source: ColdChainTempSource;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  humidity_pct: number | null;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  latitude: number | null;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  longitude: number | null;

  @Column({ type: 'timestamp with time zone' })
  recorded_at: Date;

  @Column({ type: 'boolean', default: false })
  is_excursion: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
