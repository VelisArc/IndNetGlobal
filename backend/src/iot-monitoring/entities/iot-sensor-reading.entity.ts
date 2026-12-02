import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IOT_READING_TYPE = [
  'temperature',
  'humidity',
  'pressure',
  'weight',
  'vibration',
  'energy',
  'location',
  'rfid',
  'custom',
] as const;
export type IotReadingType = (typeof IOT_READING_TYPE)[number];

@Entity('iot_sensor_readings')
@Check(
  "CHK_iot_reading_type",
  "type IN ('temperature','humidity','pressure','weight','vibration','energy','location','rfid','custom')",
)
@Index('IDX_iot_reading_device_time', ['device_id', 'reading_time', 'created_at'])
@Index('IDX_iot_reading_org_time', ['organization_id', 'reading_time', 'created_at'])
@Index('IDX_iot_reading_type', ['organization_id', 'type', 'reading_time'])
export class IotSensorReading {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  device_id: string;

  @Column({ type: 'varchar', length: 40, default: 'temperature' })
  type: IotReadingType;

  @Column({ type: 'decimal', precision: 15, scale: 4, default: 0 })
  value: number;

  @Column({ length: 20, default: '' })
  unit: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: Date })
  reading_time: Date;

  @Column({ type: 'text', default: '' })
  quality: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
