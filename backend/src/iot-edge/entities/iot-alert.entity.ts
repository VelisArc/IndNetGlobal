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

export enum IotAlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
  EMERGENCY = 'emergency',
}

export enum IotAlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
  FALSE_POSITIVE = 'false_positive',
}

export enum IotAlertType {
  THRESHOLD_EXCEEDED = 'threshold_exceeded',
  THRESHOLD_BREACH = 'threshold_breach',
  RATE_OF_CHANGE = 'rate_of_change',
  DEVICE_OFFLINE = 'device_offline',
  DEVICE_ONLINE = 'device_online',
  CONNECTIVITY_LOST = 'connectivity_lost',
  CONNECTIVITY_RESTORED = 'connectivity_restored',
  BATTERY_LOW = 'battery_low',
  FIRMWARE_UPDATE = 'firmware_update',
  SECURITY_BREACH = 'security_breach',
  ANOMALY_DETECTED = 'anomaly_detected',
  PREDICTIVE_MAINTENANCE = 'predictive_maintenance',
  CALIBRATION_DUE = 'calibration_due',
  CUSTOM = 'custom',
}

@Entity('iot_alerts')
@Index(['organization_id', 'status'])
@Index(['device_id', 'status'])
@Index(['alert_type', 'severity'])
@Index(['created_at'])
@Index(['acknowledged_at'])
export class IotAlert {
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

  @ManyToOne(() => IotDevice, (device) => device.alerts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id' })
  device: IotDevice;

  @Column({ type: 'simple-enum', enum: IotAlertType })
  @Index()
  alert_type: IotAlertType;

  @Column({ type: 'simple-enum', enum: IotAlertSeverity })
  @Index()
  severity: IotAlertSeverity;

  @Column({ type: 'simple-enum', enum: IotAlertStatus, default: IotAlertStatus.ACTIVE })
  @Index()
  status: IotAlertStatus;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  metric_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  trigger_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  threshold_value: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit: string;

  @Column({ type: 'simple-json', nullable: true })
  condition: {
    operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'change_gt' | 'change_lt';
    threshold: number;
    window_seconds?: number;
    consecutive_breaches?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  context: {
    previous_value?: number;
    trend?: 'increasing' | 'decreasing' | 'stable' | 'volatile';
    related_metrics?: Record<string, number>;
    device_status?: string;
    location?: { lat: number; lng: number };
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acknowledged_by' })
  acknowledger: User;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'text', nullable: true })
  acknowledgment_notes: string;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  escalation: {
    level: number;
    escalated_at?: string;
    escalated_to?: string;
    escalation_policy_id?: string;
    notifications_sent?: Array<{
      channel: string;
      recipient: string;
      sent_at: string;
      status: 'sent' | 'delivered' | 'failed';
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  actions_taken: Array<{
    action: string;
    performed_by: string;
    performed_at: string;
    result?: string;
    notes?: string;
  }>;

  @Column({ type: 'int', default: 0 })
  occurrence_count: number;

  @Column({ type: Date, nullable: true })
  first_occurrence_at: Date;

  @Column({ type: Date, nullable: true })
  last_occurrence_at: Date;

  @Column({ type: 'boolean', default: false })
  is_correlated: boolean;

  @Column({ type: 'uuid', nullable: true })
  correlation_id: string;

  @CreateDateColumn()
  @Index()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}