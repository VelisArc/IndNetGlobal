import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CommandType {
  REBOOT = 'reboot',
  SHUTDOWN = 'shutdown',
  FACTORY_RESET = 'factory_reset',
  CONFIGURE = 'configure',
  CALIBRATE = 'calibrate',
  UPDATE_FIRMWARE = 'update_firmware',
  CUSTOM = 'custom',
}

export enum CommandStatus {
  PENDING = 'pending',
  SENT = 'sent',
  ACKNOWLEDGED = 'acknowledged',
  EXECUTED = 'executed',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
  CANCELLED = 'cancelled',
}

export enum CommandPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity({ name: 'iot_edge_command' })
@Index(['organization_id', 'device_id', 'status'])
@Index(['organization_id', 'command_type'])
@Index(['organization_id', 'created_at'])
export class EdgeCommand {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'device_id' })
  deviceId: string;

  @Column({ type: 'varchar', length: 200, name: 'device_name', nullable: true })
  deviceName: string | null;

  @Column({
    type: 'enum',
    enum: CommandType,
    name: 'command_type',
  })
  commandType: CommandType;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: CommandStatus,
    name: 'status',
    default: CommandStatus.PENDING,
  })
  status: CommandStatus;

  @Column({
    type: 'enum',
    enum: CommandPriority,
    name: 'priority',
    default: CommandPriority.NORMAL,
  })
  priority: CommandPriority;

  @Column({ type: 'jsonb', name: 'payload', default: '{}' })
  payload: Record<string, unknown>;

  @Column({ type: 'text', name: 'result', nullable: true })
  result: string | null;

  @Column({ type: 'text', name: 'error_message', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'timestamp with time zone', name: 'sent_at', nullable: true })
  sentAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'acknowledged_at', nullable: true })
  acknowledgedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'executed_at', nullable: true })
  executedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'expires_at', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'int', name: 'timeout_seconds', default: 300 })
  timeoutSeconds: number;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
