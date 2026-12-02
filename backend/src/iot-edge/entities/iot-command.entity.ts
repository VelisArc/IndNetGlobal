import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { IotDevice } from './iot-device.entity';

export enum IotCommandStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  SENT = 'sent',
  DELIVERED = 'delivered',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
  CANCELLED = 'cancelled',
  REJECTED = 'rejected',
}

export enum IotCommandType {
  SET_VALUE = 'set_value',
  TOGGLE = 'toggle',
  START = 'start',
  STOP = 'stop',
  REBOOT = 'reboot',
  RESET = 'reset',
  CALIBRATE = 'calibrate',
  UPDATE_FIRMWARE = 'update_firmware',
  UPDATE_CONFIG = 'update_config',
  READ_REGISTER = 'read_register',
  WRITE_REGISTER = 'write_register',
  EXECUTE_SCRIPT = 'execute_script',
  TAKE_PHOTO = 'take_photo',
  START_RECORDING = 'start_recording',
  STOP_RECORDING = 'stop_recording',
  EMERGENCY_STOP = 'emergency_stop',
  CUSTOM = 'custom',
}

@Entity('iot_commands')
@Index(['organization_id', 'status'])
@Index(['device_id', 'status'])
@Index(['command_type', 'status'])
@Index(['created_at'])
@Index(['scheduled_at'])
export class IotCommand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  device_id: string;

  @ManyToOne(() => IotDevice, (device) => device.commands, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IotDevice;

  @Column({ type: 'simple-enum', enum: IotCommandType })
  @Index()
  command_type: IotCommandType;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: IotCommandStatus, default: IotCommandStatus.PENDING })
  @Index()
  status: IotCommandStatus;

  @Column({ type: 'simple-json', nullable: true })
  parameters: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  payload: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'uuid', nullable: true })
  initiated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'initiated_by' })
  initiator: User;

  @Column({ type: Date, nullable: true })
  queued_at: Date;

  @Column({ type: Date, nullable: true })
  sent_at: Date;

  @Column({ type: Date, nullable: true })
  delivered_at: Date;

  @Column({ type: Date, nullable: true })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  result: {
    success: boolean;
    output?: any;
    error_code?: string;
    error_message?: string;
    execution_time_ms?: number;
    response_payload?: any;
  };

  @Column({ type: 'int', default: 0 })
  retry_count: number;

  @Column({ type: 'int', default: 3 })
  max_retries: number;

  @Column({ type: 'int', default: 30 })
  timeout_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  acknowledgment: {
    acknowledged: boolean;
    acknowledged_by?: string;
    acknowledged_at?: string;
    ack_payload?: any;
  };

  @Column({ type: 'uuid', nullable: true })
  correlation_id: string;

  @Column({ type: 'boolean', default: false })
  requires_confirmation: boolean;

  @Column({ type: 'boolean', default: false })
  confirmed: boolean;

  @Column({ type: 'uuid', nullable: true })
  confirmed_by: string;

  @Column({ type: Date, nullable: true })
  confirmed_at: Date;

  @CreateDateColumn()
  @Index()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}