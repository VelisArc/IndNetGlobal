import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const YARD_SPOT_TYPES = [
  'trailer',
  'chassis',
  'docked',
  'stage',
  'overflow',
] as const;
export type YardSpotType = (typeof YARD_SPOT_TYPES)[number];

export const YARD_SPOT_STATUSES = [
  'empty',
  'occupied',
  'reserved',
  'blocked',
  'maintenance',
] as const;
export type YardSpotStatus = (typeof YARD_SPOT_STATUSES)[number];

/** A parking/staging location in the yard where trailers wait. */
@Entity('yd_spots')
@Check(
  'CHK_spot_type',
  "spot_type IN ('trailer','chassis','docked','stage','overflow')",
)
@Check(
  'CHK_spot_status',
  "status IN ('empty','occupied','reserved','blocked','maintenance')",
)
@Index('UQ_yard_spot_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_spot_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_spot_org_zone', ['organization_id', 'warehouse_id', 'zone'])
export class YardSpot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  warehouse_id: string;

  @Column({ length: 60 })
  code: string;

  @Column({ length: 60, default: '' })
  zone: string;

  @Column({ type: 'varchar', length: 16, default: 'trailer' })
  spot_type: YardSpotType;

  @Column({ type: 'varchar', length: 16, default: 'empty' })
  status: YardSpotStatus;

  @Column({ length: 60, default: '' })
  trailer_no: string;

  @Column({ length: 120, default: '' })
  asset_ref: string;

  @Column({ length: 40, default: '' })
  temperature_zone: string;

  @Column({ type: 'boolean', default: false })
  supports_cold_chain: boolean;

  @Column({ type: 'integer', default: 0 })
  max_trailer_length_ft: number;

  @Column({ type: 'timestamptz', nullable: true })
  occupied_since: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}