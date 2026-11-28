import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EquipmentEntity } from './equipment.entity';

export enum SensorType {
  TEMPERATURE = 'temperature',
  VIBRATION = 'vibration',
  PRESSURE = 'pressure',
  CURRENT = 'current',
  VOLTAGE = 'voltage',
  POWER = 'power',
  HUMIDITY = 'humidity',
  FLOW = 'flow',
  LEVEL = 'level',
  POSITION = 'position',
  SPEED = 'speed',
  ACCELERATION = 'acceleration',
  FORCE = 'force',
  TORQUE = 'torque',
  SOUND = 'sound',
  LIGHT = 'light',
  GAS = 'gas',
  PARTICULATE = 'particulate',
  OTHER = 'other',
}

export enum SensorStatus {
  NORMAL = 'normal',
  WARNING = 'warning',
  CRITICAL = 'critical',
  OFFLINE = 'offline',
  CALIBRATING = 'calibrating',
  ERROR = 'error',
}

@Entity('pm_sensor_readings')
@Index(['equipment_id', 'sensor_id', 'timestamp'])
@Index(['equipment_id', 'timestamp'])
@Index(['timestamp'])
@Index(['status'])
export class SensorReadingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  equipment_id: string;

  @ManyToOne(() => EquipmentEntity, (e) => e.sensor_readings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'equipment_id' })
  equipment: EquipmentEntity;

  @Column({ length: 100 })
  sensor_id: string;

  @Column({
    type: 'enum',
    enum: SensorType,
  })
  sensor_type: SensorType;

  @Column({ length: 100 })
  sensor_name: string;

  @Column({ length: 50 })
  unit: string;

  @Column('numeric', { precision: 20, scale: 6 })
  value: number;

  @Column({ nullable: true })
  raw_value: number;

  @Column({ nullable: true })
  calibrated_value: number;

  @Column({
    type: 'enum',
    enum: SensorStatus,
    default: SensorStatus.NORMAL,
  })
  status: SensorStatus;

  @Column({ nullable: true })
  threshold_warning_min: number;

  @Column({ nullable: true })
  threshold_warning_max: number;

  @Column({ nullable: true })
  threshold_critical_min: number;

  @Column({ nullable: true })
  threshold_critical_max: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    quality?: 'good' | 'uncertain' | 'bad';
    signal_strength?: number;
    battery_level?: number;
    firmware_version?: string;
    location?: string;
  };

  @Column({ nullable: true })
  anomaly_score: number; // 0-1, from ML model

  @Column({ nullable: true })
  is_anomaly: boolean;

  @CreateDateColumn({ name: 'timestamp' })
  timestamp: Date;
}