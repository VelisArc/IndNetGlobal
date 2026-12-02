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

export enum IotRuleType {
  ALERT = 'alert',
  COMMAND = 'command',
  NOTIFICATION = 'notification',
  DATA_TRANSFORM = 'data_transform',
  AGGREGATION = 'aggregation',
  ROUTING = 'routing',
  ENRICHMENT = 'enrichment',
  VALIDATION = 'validation',
  CUSTOM = 'custom',
}

export enum IotRuleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  DISABLED = 'disabled',
  ERROR = 'error',
}

export enum IotRuleTriggerType {
  TELEMETRY = 'telemetry',
  SCHEDULE = 'schedule',
  DEVICE_STATUS = 'device_status',
  ALERT = 'alert',
  COMMAND_RESULT = 'command_result',
  MANUAL = 'manual',
  WEBHOOK = 'webhook',
  CUSTOM = 'custom',
}

@Entity('iot_rules')
@Index(['organization_id', 'status'])
@Index(['rule_type', 'status'])
@Index(['trigger_type', 'status'])
export class IotRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: IotRuleType })
  @Index()
  rule_type: IotRuleType;

  @Column({ type: 'simple-enum', enum: IotRuleStatus, default: IotRuleStatus.DRAFT })
  @Index()
  status: IotRuleStatus;

  @Column({ type: 'simple-enum', enum: IotRuleTriggerType })
  trigger_type: IotRuleTriggerType;

  @Column({ type: 'simple-json', nullable: true })
  trigger_config: {
    device_ids?: string[];
    device_types?: string[];
    metric_names?: string[];
    tag_filters?: Record<string, string>;
    schedule?: {
      cron?: string;
      interval_seconds?: number;
      timezone?: string;
    };
    conditions?: Array<{
      field: string;
      operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains' | 'regex';
      value: any;
      logic?: 'and' | 'or';
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  action_config: {
    actions: Array<{
      type: 'create_alert' | 'send_command' | 'send_notification' | 'transform_data' | 'aggregate_data' | 'route_data' | 'enrich_data' | 'validate_data' | 'call_webhook' | 'execute_function';
      config: Record<string, any>;
      condition?: {
        field: string;
        operator: string;
        value: any;
      };
    }>;
    execute_on_match: boolean;
    execute_on_no_match?: boolean;
    continue_on_error: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  throttle: {
    max_executions_per_minute?: number;
    max_executions_per_hour?: number;
    max_executions_per_day?: number;
    cooldown_seconds?: number;
    key_fields?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  enrichment: {
    static_fields?: Record<string, any>;
    lookup_tables?: Array<{
      name: string;
      key_field: string;
      value_field: string;
      source: string;
    }>;
    computed_fields?: Array<{
      name: string;
      expression: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  validation: {
    schema?: any;
    required_fields?: string[];
    custom_validators?: Array<{
      name: string;
      expression: string;
      error_message: string;
    }>;
  };

  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: 'int', default: 0 })
  success_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: Date, nullable: true })
  last_executed_at: Date;

  @Column({ type: Date, nullable: true })
  last_error_at: Date;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}