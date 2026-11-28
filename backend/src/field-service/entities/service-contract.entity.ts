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
import { Sla } from './sla.entity';

export enum ServiceContractStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
  RENEWAL_PENDING = 'renewal_pending',
}

export enum ServiceContractType {
  PREVENTIVE_MAINTENANCE = 'preventive_maintenance',
  CORRECTIVE_MAINTENANCE = 'corrective_maintenance',
  FULL_SERVICE = 'full_service',
  INSPECTION_ONLY = 'inspection_only',
  EMERGENCY_ONLY = 'emergency_only',
  PARTS_AND_LABOR = 'parts_and_labor',
  LABOR_ONLY = 'labor_only',
  MANAGED_SERVICES = 'managed_services',
  CUSTOM = 'custom',
}

export enum BillingFrequency {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUALLY = 'semi_annually',
  ANNUALLY = 'annually',
  PER_VISIT = 'per_visit',
}

@Entity('field_service_contracts')
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'status'])
@Index(['contract_number'], { unique: true })
@Index(['start_date', 'end_date'])
export class ServiceContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50 })
  contract_number: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ServiceContractType,
    default: ServiceContractType.FULL_SERVICE,
  })
  type: ServiceContractType;

  @Column({
    type: 'enum',
    enum: ServiceContractStatus,
    default: ServiceContractStatus.DRAFT,
  })
  status: ServiceContractStatus;

  @Column({ nullable: true })
  customer_id: string;

  @Column({ length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'text', nullable: true })
  customer_address: string;

  @Column({ nullable: true })
  account_manager_id: string;

  @Column({ nullable: true })
  sales_rep_id: string;

  @Column()
  start_date: Date;

  @Column()
  end_date: Date;

  @Column({ nullable: true })
  auto_renew: boolean;

  @Column({ nullable: true })
  renewal_notice_days: number;

  @Column({
    type: 'enum',
    enum: BillingFrequency,
    default: BillingFrequency.MONTHLY,
  })
  billing_frequency: BillingFrequency;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  contract_value: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  down_payment: number;

  @Column('simple-json', { nullable: true })
  billing_schedule: Array<{
    due_date: Date;
    amount: number;
    description: string;
    status: 'pending' | 'paid' | 'overdue' | 'cancelled';
    invoice_id?: string;
    paid_date?: Date;
  }>;

  @Column('simple-json', { nullable: true })
  covered_assets: Array<{
    asset_id: string;
    asset_name: string;
    serial_number?: string;
    model?: string;
    manufacturer?: string;
    install_date?: Date;
    location?: string;
    criticality: 'low' | 'medium' | 'high' | 'critical';
    specifications?: Record<string, any>;
  }>;

  @Column('simple-json', { nullable: true })
  covered_services: Array<{
    service_type: string;
    description: string;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semi_annually' | 'annually' | 'on_demand';
    estimated_hours: number;
    included: boolean;
    overage_rate?: number;
  }>;

  @Column('simple-json', { nullable: true })
  exclusions: Array<{
    description: string;
    reason: string;
  }>;

  @Column('simple-json', { nullable: true })
  terms_and_conditions: {
    response_time_hours?: number;
    resolution_time_hours?: number;
    uptime_guarantee_percentage?: number;
    penalty_clauses?: Array<{
      condition: string;
      penalty: string;
    }>;
    termination_clause?: string;
    liability_limit?: number;
    force_majeure?: boolean;
  };

  @Column('simple-json', { nullable: true })
  sla_id: string;

  @ManyToOne(() => Sla, { nullable: true })
  @JoinColumn({ name: 'sla_id' })
  sla: Sla;

  @Column('simple-json', { nullable: true })
  performance_metrics: {
    total_visits: number;
    completed_visits: number;
    missed_visits: number;
    avg_response_time_hours: number;
    avg_resolution_time_hours: number;
    customer_satisfaction_score: number;
    contract_utilization_percentage: number;
  };

  @Column('simple-json', { nullable: true })
  documents: Array<{
    id: string;
    name: string;
    type: 'contract' | 'amendment' | 'appendix' | 'certificate' | 'insurance';
    url: string;
    signed_at?: Date;
    signed_by?: string;
  }>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}