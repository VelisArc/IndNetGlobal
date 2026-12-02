import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLD_CHAIN_ASSET_TYPE = [
  'reefer_truck',
  'reefer_container',
  'cold_room',
  'freezer_room',
  'refrigerated_van',
  'thermal_box',
] as const;
export type ColdChainAssetType = (typeof COLD_CHAIN_ASSET_TYPE)[number];

export const COLD_CHAIN_ASSET_STATUS = [
  'active',
  'maintenance',
  'out_of_service',
  'retired',
] as const;
export type ColdChainAssetStatus = (typeof COLD_CHAIN_ASSET_STATUS)[number];

/** A temperature-controlled asset used in cold chain logistics. */
@Entity('cold_chain_assets')
@Check(
  "CHK_cold_chain_asset_type",
  "asset_type IN ('reefer_truck','reefer_container','cold_room','freezer_room','refrigerated_van','thermal_box')",
)
@Check(
  "CHK_cold_chain_asset_status",
  "status IN ('active','maintenance','out_of_service','retired')",
)
@Index('UQ_cold_chain_asset_code', ['organization_id', 'asset_code'], { unique: true })
@Index('IDX_cold_chain_asset_org_type', ['organization_id', 'asset_type'])
@Index('IDX_cold_chain_asset_org_status', ['organization_id', 'status'])
export class ColdChainAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  asset_code: string;

  @Column({ length: 200 })
  asset_name: string;

  @Column({ type: 'varchar', length: 40 })
  asset_type: ColdChainAssetType;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: ColdChainAssetStatus;

  @Column({ length: 120, nullable: true })
  location: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  min_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  max_temperature_c: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  target_temperature_c: number;

  @Column({ type: 'boolean', default: true })
  monitoring_enabled: boolean;

  @Column({ type: 'integer', default: 300 })
  monitoring_interval_seconds: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
