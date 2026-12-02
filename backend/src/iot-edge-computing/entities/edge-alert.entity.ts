import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum AlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

export enum AlertType {
  DEVICE_OFFLINE = 'device_offline',
  DEVICE_ONLINE = 'device_online',
  HIGH_TEMPERATURE = 'high_temperature',
  LOW_BATTERY = 'low_battery',
  CONNECTIVITY_LOSS = 'connectivity_loss',
  DEPLOYMENT_FAILURE = 'deployment_failure',
  COMMAND_FAILURE = 'command_failure',
  THRESHOLD_BREACH = 'threshold_breach',
  ANOMALY_DETECTED = 'anomaly_detected',
  CUSTOM = 'custom',
}

@Entity({ name: 'iot_edge_alert' })
@Index(['organization_id', 'device_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'alert_type'])
@Index(['organization_id', 'created_at'])
export class EdgeAlert {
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
    enum: AlertType,
    name: 'alert_type',
  })
  alertType: AlertType;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    name: 'severity',
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    name: 'status',
    default: AlertStatus.OPEN,
  })
  status: AlertStatus;

  @Column({ type: 'jsonb', name: 'trigger_data', default: '{}' })
  triggerData: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'thresholds', default: '{}' })
  thresholds: Record<string, { min?: number; max?: number }>;

  @Column({ type: 'uuid', name: 'acknowledged_by', nullable: true })
  acknowledgedBy: string | null;

  @Column({ type: 'timestamp with time zone', name: 'acknowledged_at', nullable: true })
  acknowledgedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'resolved_at', nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'text', name: 'resolution_notes', nullable: true })
  resolutionNotes: string | null;

  @Column({ type: 'boolean', name: 'is_suppressed', default: false })
  isSuppressed: boolean;

  @Column({ type: 'timestamp with time zone', name: 'suppressed_until', nullable: true })
  suppressedUntil: Date | null;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
