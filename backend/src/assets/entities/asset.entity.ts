import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ASSET_STATUSES = [
  'in_service',
  'under_maintenance',
  'idle',
  'out_of_service',
  'retired',
  'disposed',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_CRITICALITY = ['low', 'medium', 'high', 'critical'] as const;
export type AssetCriticality = (typeof ASSET_CRITICALITY)[number];

@Entity('assets')
@Check(
  'CHK_asset_status',
  "status IN ('in_service','under_maintenance','idle','out_of_service','retired','disposed')",
)
@Check('CHK_asset_criticality', "criticality IN ('low','medium','high','critical')")
@Check('CHK_asset_purchase_value', 'purchase_value >= 0')
@Check('CHK_asset_life', 'useful_life_years > 0')
@Index('UQ_asset_code', ['organization_id', 'asset_code'], { unique: true })
@Index('IDX_assets_org_status', ['organization_id', 'status', 'criticality'])
@Index('IDX_assets_org_location', ['organization_id', 'location', 'category'])
export class Asset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  asset_code: string;

  @Column({ length: 300 })
  name: string;

  @Column({ length: 120, default: '' })
  category: string;

  @Column({ length: 200, default: '' })
  manufacturer: string;

  @Column({ length: 200, default: '' })
  model_number: string;

  @Column({ length: 120, default: '' })
  serial_number: string;

  @Column({ length: 200, default: '' })
  location: string;

  @Column({ length: 120, default: '' })
  custodian_name: string;

  @Column({ type: 'varchar', length: 30, default: 'medium' })
  criticality: AssetCriticality;

  @Column({ type: 'varchar', length: 30, default: 'in_service' })
  status: AssetStatus;

  @Column({ type: Date, nullable: true })
  purchase_date: Date | null;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  purchase_value: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  residual_value: number;

  @Column({ type: 'int', default: 5 })
  useful_life_years: number;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  accumulated_depreciation: number;

  @Column({ type: Date, nullable: true })
  warranty_expiry: Date | null;

  @Column({ length: 200, default: '' })
  supplier_name: string;

  @Column('uuid', { nullable: true })
  purchase_order_id: string | null;

  /** Meter reading driving meter-based maintenance. */
  @Column({ type: 'int', default: 0 })
  meter_reading: number;

  @Column({ type: 'int', default: 0 })
  meter_unit_hours: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  creator_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
