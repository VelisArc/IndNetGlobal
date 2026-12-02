import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DOCK_DOOR_TYPES = [
  'dock_leveler',
  'drive_in',
  'rail',
  'cross_dock',
  'bulk',
] as const;
export type DockDoorType = (typeof DOCK_DOOR_TYPES)[number];

export const DOCK_DOOR_STATUSES = [
  'available',
  'occupied',
  'maintenance',
  'blocked',
] as const;
export type DockDoorStatus = (typeof DOCK_DOOR_STATUSES)[number];

/** A physical loading/unloading door at one warehouse. */
@Entity('yd_doors')
@Check(
  'CHK_dock_door_status',
  "status IN ('available','occupied','maintenance','blocked')",
)
@Check(
  'CHK_dock_door_type',
  "door_type IN ('dock_leveler','drive_in','rail','cross_dock','bulk')",
)
@Check('CHK_dock_door_length', 'max_trailer_length_ft >= 0')
@Index('UQ_dock_door_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_dock_door_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_dock_door_org_warehouse', ['organization_id', 'warehouse_id', 'status'])
export class DockDoor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  warehouse_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200, default: '' })
  name: string;

  @Column({ type: 'varchar', length: 16, default: 'dock_leveler' })
  door_type: DockDoorType;

  @Column({ type: 'varchar', length: 16, default: 'available' })
  status: DockDoorStatus;

  @Column({ type: 'boolean', default: false })
  supports_cold_chain: boolean;

  @Column({ type: 'integer', default: 0 })
  max_trailer_length_ft: number;

  @Column({ length: 40, default: '' })
  temperature_zone: string;

  @Column({ length: 60, default: '' })
  trailer_no: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}