import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SLOType {
  AVAILABILITY = 'availability',
  LATENCY = 'latency',
  THROUGHPUT = 'throughput',
  ERROR_RATE = 'error_rate',
  DURABILITY = 'durability',
  COVERAGE = 'coverage',
}

export enum SLOStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum ErrorBudgetPolicy {
  ALERT_ONLY = 'alert_only',
  SLOW_DOWN = 'slow_down',
  STOP_DEPLOYMENTS = 'stop_deployments',
}

export enum ComplianceStatus {
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  AT_RISK = 'at_risk',
}

@Entity('slo_platform_objectives')
@Index('IDX_slo_platform_org_status', ['organization_id', 'status'])
@Index('IDX_slo_platform_type', ['slo_type'])
@Index('IDX_slo_platform_created', ['created_at'])
export class ServiceLevelObjective {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 36, nullable: true })
  created_by_id: string | null;

  @Column({ length: 200 })
  slo_name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 32 })
  slo_type: SLOType;

  @Column({ type: 'varchar', length: 24, default: SLOStatus.DRAFT })
  status: SLOStatus;

  @Column({ type: 'text', nullable: true })
  service_name: string | null;

  @Column({ type: 'text', nullable: true })
  service_version: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  slo_definition: Record<string, any>;

  @Column({ type: 'float', default: 99.9 })
  target_value: number;

  @Column({ length: 32, default: '%' })
  target_unit: string;

  @Column({ type: 'simple-json', default: '{}' })
  measurement_window: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  error_budget_policy: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  indicators: any[];

  @Column({ type: 'simple-json', default: '[]' })
  alerts: any[];

  @Column({
    type: 'varchar',
    length: 32,
    default: ErrorBudgetPolicy.ALERT_ONLY,
  })
  error_budget_policy_type: ErrorBudgetPolicy;

  @Column({ type: 'float', default: 0.1 })
  error_budget_percent: number;

  @Column({ type: 'float', default: 0.1 })
  error_budget_remaining_percent: number;

  @Column({ type: 'float', default: 0 })
  error_budget_consumed_percent: number;

  @Column({ type: 'float', default: 0 })
  burn_rate: number;

  @Column({ type: 'float', default: 0 })
  current_value: number;

  @Column({ type: 'float', default: 100 })
  compliance_score: number;

  @Column({
    type: 'varchar',
    length: 24,
    default: ComplianceStatus.COMPLIANT,
  })
  compliance_status: ComplianceStatus;

  @Column({ type: 'integer', default: 0 })
  total_measurements: number;

  @Column({ type: 'integer', default: 0 })
  compliant_measurements: number;

  @Column({ type: 'integer', default: 0 })
  non_compliant_measurements: number;

  @Column({ type: 'integer', default: 0 })
  breach_count: number;

  @Column({ nullable: true })
  last_measurement_at: Date | null;

  @Column({ nullable: true })
  last_evaluated_at: Date | null;

  @Column({ type: 'text', nullable: true })
  owner_team: string | null;

  @Column({ type: 'text', nullable: true })
  stakeholder_team: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('slo_platform_measurements')
@Index('IDX_slo_platform_meas_org_slo', ['organization_id', 'slo_id'])
@Index('IDX_slo_platform_meas_at', ['measured_at'])
export class SLOMeasurement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 36 })
  slo_id: string;

  @Column({ type: 'float' })
  measured_value: number;

  @Column({ type: 'boolean', default: false })
  is_compliant: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column()
  measured_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
