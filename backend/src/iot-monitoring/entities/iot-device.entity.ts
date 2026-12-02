import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IOT_DEVICE_TYPE = [
  'temperature_sensor',
  'humidity_sensor',
  'pressure_sensor',
  'weight_sensor',
  'vibration_sensor',
  'energy_meter',
  'gps_tracker',
  'rfid_reader',
  'camera',
  'plc_controller',
] as const;
export type IotDeviceType = (typeof IOT_DEVICE_TYPE)[number];

export const IOT_DEVICE_STATUS = [
  'online',
  'offline',
  'maintenance',
  'error',
  'decommissioned',
] as const;
export type IotDeviceStatus = (typeof IOT_DEVICE_STATUS)[number];

@Entity('iot_devices')
@Check(
  "CHK_iot_device_type",
  "type IN ('temperature_sensor','humidity_sensor','pressure_sensor','weight_sensor','vibration_sensor','energy_meter','gps_tracker','rfid_reader','camera','plc_controller')",
)
@Check(
  "CHK_iot_device_status",
  "status IN ('online','offline','maintenance','error','decommissioned')",
)
@Index('UQ_iot_device_device_id', ['organization_id', 'device_id'], {
  unique: true,
})
@Index('IDX_iot_device_org_status', ['organization_id', 'status'])
@Index('IDX_iot_device_org_type', ['organization_id', 'type'])
@Index('IDX_iot_device_warehouse', ['organization_id', 'warehouse_id'])
export class IotDevice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  device_id: string;

  @Column({ length: 120 })
  device_name: string;

  @Column({ type: 'varchar', length: 40, default: 'temperature_sensor' })
  type: IotDeviceType;

  @Column({ type: 'varchar', length: 24, default: 'offline' })
  status: IotDeviceStatus;

  @Column({ length: 40, default: '' })
  warehouse_id: string;

  @Column({ length: 40, default: '' })
  location: string;

  @Column({ length: 100, default: '' })
  manufacturer: string;

  @Column({ length: 100, default: '' })
  model: string;

  @Column({ length: 100, default: '' })
  firmware_version: string;

  @Column({ type: 'text', default: '' })
  ip_address: string;

  @Column({ type: 'text', default: '' })
  mac_address: string;

  @Column({ type: 'simple-json', default: '{}' })
  capabilities: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  config: Record<string, unknown>;

  @Column({ nullable: true })
  last_seen_at: Date | null;

  @Column({ type: 'text', default: '' })
  last_error: string;

  @Column({ default: 0 })
  error_count: number;

  @Column({ nullable: true })
  installed_at: Date | null;

  @Column({ nullable: true })
  decommissioned_at: Date | null;

  @Column({ type: 'text', default: '' })
  installed_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
