import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum SlaStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
}

export enum SlaTier {
  BRONZE = 'bronze',
  SILVER = 'silver',
  GOLD = 'gold',
  PLATINUM = 'platinum',
  DIAMOND = 'diamond',
  CUSTOM = 'custom',
}

export enum SlaMetricType {
  RESPONSE_TIME = 'response_time',
  RESOLUTION_TIME = 'resolution_time',
  UPTIME = 'uptime',
  FIRST_TIME_FIX_RATE = 'first_time_fix_rate',
  CUSTOMER_SATISFACTION = 'customer_satisfaction',
  TECHNICIAN_UTILIZATION = 'technician_utilization',
  ON_TIME_ARRIVAL = 'on_time_arrival',
  SCHEDULE_ADHERENCE = 'schedule_adherence',
  PARTS_AVAILABILITY = 'parts_availability',
  CUSTOM = 'custom',
}

export enum SlaMeasurementPeriod {
  HOURLY = 'hourly',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUALLY = 'annually',
}

@Entity('field_slas')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'tier'])
export class Sla {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 255, nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SlaTier,
    default: SlaTier.SILVER,
  })
  tier: SlaTier;

  @Column({
    type: 'enum',
    enum: SlaStatus,
    default: SlaStatus.DRAFT,
  })
  status: SlaStatus;

  @Column('simple-json')
  metrics: Array<{
    id: string;
    type: SlaMetricType;
    name: string;
    description: string;
    target_value: number;
    unit: 'minutes' | 'hours' | 'percentage' | 'count' | 'score';
    measurement_period: SlaMeasurementPeriod;
    criticality: 'low' | 'medium' | 'high' | 'critical';
    business_hours_only: boolean;
    business_hours?: {
      days_of_week: number[];
      start_time: string;
      end_time: string;
      timezone: string;
      holidays?: Date[];
    };
    escalation_thresholds: Array<{
      threshold: number; // Percentage of target
      action: 'notify' | 'escalate' | 'penalty' | 'credit';
      notification_channels: string[];
      escalation_contact?: string;
      penalty_amount?: number;
      credit_percentage?: number;
    }>;
    exclusions?: Array<{
      condition: string;
      description: string;
    }>;
  }>;

  @Column('simple-json', { nullable: true })
  penalties: Array<{
    metric_id: string;
    trigger: 'threshold_breach' | 'repeated_breach' | 'chronic_failure';
    penalty_type: 'service_credit' | 'financial_penalty' | 'contract_extension' | 'priority_upgrade';
    calculation: 'percentage_of_monthly_fee' | 'fixed_amount' | 'percentage_of_affected_service' | 'tier_downgrade';
    value: number;
    max_per_period?: number;
    currency: string;
  }>;

  @Column('simple-json', { nullable: true })
  credits: Array<{
    metric_id: string;
    trigger: 'exceeds_target' | 'consistent_performance';
    credit_type: 'service_credit' | 'discount' | 'upgrade';
    calculation: 'percentage_of_monthly_fee' | 'fixed_amount';
    value: number;
    max_per_period?: number;
  }>;

  @Column('simple-json', { nullable: true })
  reporting: {
    frequency: SlaMeasurementPeriod;
    format: 'pdf' | 'excel' | 'dashboard' | 'api';
    recipients: string[];
    include_trends: boolean;
    include_root_cause: boolean;
    retention_months: number;
  };

  @Column('simple-json', { nullable: true })
  review_schedule: {
    frequency: 'quarterly' | 'semi_annually' | 'annually';
    next_review_date: Date;
    reviewer_ids: string[];
    approval_required: boolean;
  };

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}