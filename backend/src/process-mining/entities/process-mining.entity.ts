import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ProcessType {
  END_TO_END = 'end_to_end',
  ORDER_TO_CASH = 'order_to_cash',
  PROCURE_TO_PAY = 'procure_to_pay',
  MANUFACTURING = 'manufacturing',
  LOGISTICS = 'logistics',
  HR = 'hr',
  FINANCE = 'finance',
  CUSTOMER_SERVICE = 'customer_service',
  IT = 'it',
  CUSTOM = 'custom',
}

export enum ProcessStatus {
  DISCOVERED = 'discovered',
  ANALYZING = 'analyzing',
  OPTIMIZED = 'optimized',
  MONITORED = 'monitored',
  ARCHIVED = 'archived',
}

export enum EventLogStatus {
  UPLOADED = 'uploaded',
  PROCESSING = 'processing',
  PROCESSED = 'processed',
  FAILED = 'failed',
  ARCHIVED = 'archived',
}

export enum ConformanceStatus {
  CONFORMANT = 'conformant',
  NON_CONFORMANT = 'non_conformant',
  PARTIAL = 'partial',
  UNKNOWN = 'unknown',
}

export enum VariantStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

@Entity('pm_processes')
@Index(['organization_id', 'process_type', 'status'])
@Index(['process_code', 'organization_id'], { unique: true })
export class Process {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  process_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ProcessType })
  process_type: ProcessType;

  @Column({ type: 'enum', enum: ProcessStatus, default: ProcessStatus.DISCOVERED })
  status: ProcessStatus;

  @Column({ type: 'jsonb', nullable: true })
  discovered_model: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  reference_model: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  optimization_model: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  kpis: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  automation_potential: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  conformance_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  avg_case_duration: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  avg_waiting_time: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cases: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => EventLog, (el) => el.process)
  event_logs: EventLog[];

  @OneToMany(() => ProcessVariant, (v) => v.process)
  variants: ProcessVariant[];

  @OneToMany(() => ConformanceCheck, (c) => c.process)
  conformance_checks: ConformanceCheck[];
}

@Entity('pm_event_logs')
@Index(['organization_id', 'process_id', 'status'])
@Index(['log_code', 'organization_id'], { unique: true })
export class EventLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  log_code: string;

  @Column({ type: 'uuid' })
  @Index()
  process_id: string;

  @ManyToOne(() => Process, (p) => p.event_logs)
  @JoinColumn({ name: 'process_id' })
  process: Process;

  @Column({ type: 'varchar', length: 255 })
  source_system: string;

  @Column({ type: 'enum', enum: EventLogStatus, default: EventLogStatus.UPLOADED })
  status: EventLogStatus;

  @Column({ type: 'int', default: 0 })
  total_events: number;

  @Column({ type: 'int', default: 0 })
  total_cases: number;

  @Column({ type: 'int', default: 0 })
  total_activities: number;

  @Column({ type: 'date', nullable: true })
  start_date: Date;

  @Column({ type: 'date', nullable: true })
  end_date: Date;

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  statistics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  quality_report: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  uploaded_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploaded_by: User;

  @Column({ type: 'timestamp', nullable: true })
  processed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('pm_process_variants')
@Index(['organization_id', 'process_id', 'status'])
@Index(['variant_code', 'organization_id'], { unique: true })
export class ProcessVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  variant_code: string;

  @Column({ type: 'uuid' })
  @Index()
  process_id: string;

  @ManyToOne(() => Process, (p) => p.variants)
  @JoinColumn({ name: 'process_id' })
  process: Process;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: VariantStatus, default: VariantStatus.ACTIVE })
  status: VariantStatus;

  @Column({ type: 'int', default: 0 })
  case_count: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  frequency_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  avg_duration: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  min_duration: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  max_duration: number;

  @Column({ type: 'jsonb', nullable: true })
  activity_sequence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  performance_metrics: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  bottlenecks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rework_activities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('pm_conformance_checks')
@Index(['organization_id', 'process_id', 'conformance_status'])
@Index(['conformance_status'])
export class ConformanceCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  process_id: string;

  @ManyToOne(() => Process, (p) => p.conformance_checks)
  @JoinColumn({ name: 'process_id' })
  process: Process;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  event_log_id: string;

  @ManyToOne(() => EventLog, { nullable: true })
  @JoinColumn({ name: 'event_log_id' })
  event_log: EventLog;

  @Column({ type: 'enum', enum: ConformanceStatus })
  conformance_status: ConformanceStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  fitness: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  precision: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  generalization: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  simplicity: number;

  @Column({ type: 'jsonb', nullable: true })
  deviations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  missing_activities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  extra_activities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  order_violations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum BottleneckType {
  RESOURCE = 'resource',
  WAIT_TIME = 'wait_time',
  REWORK = 'rework',
  DECISION = 'decision',
  HANDOFF = 'handoff',
  SYSTEM = 'system',
  POLICY = 'policy',
}

export enum BottleneckSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('pm_bottlenecks')
@Index(['organization_id', 'process_id', 'bottleneck_type'])
@Index(['severity'])
export class Bottleneck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  process_id: string;

  @ManyToOne(() => Process)
  @JoinColumn({ name: 'process_id' })
  process: Process;

  @Column({ type: 'enum', enum: BottleneckType })
  bottleneck_type: BottleneckType;

  @Column({ type: 'enum', enum: BottleneckSeverity })
  severity: BottleneckSeverity;

  @Column({ type: 'varchar', length: 255 })
  activity_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  impact_duration: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  impact_cost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  frequency: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  affected_cases_percentage: number;

  @Column({ type: 'jsonb', nullable: true })
  root_causes: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  recommendations: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum AutomationOpportunityType {
  RPA = 'rpa',
  AI_ML = 'ai_ml',
  WORKFLOW = 'workflow',
  RULE_BASED = 'rule_based',
  INTEGRATION = 'integration',
}

export enum AutomationStatus {
  IDENTIFIED = 'identified',
  FEASIBILITY = 'feasibility',
  DEVELOPMENT = 'development',
  TESTING = 'testing',
  DEPLOYED = 'deployed',
  REJECTED = 'rejected',
}

@Entity('pm_automation_opportunities')
@Index(['organization_id', 'process_id', 'status'])
@Index(['automation_type', 'status'])
export class AutomationOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  process_id: string;

  @ManyToOne(() => Process)
  @JoinColumn({ name: 'process_id' })
  process: Process;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  opportunity_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AutomationOpportunityType })
  automation_type: AutomationOpportunityType;

  @Column({ type: 'enum', enum: AutomationStatus, default: AutomationStatus.IDENTIFIED })
  status: AutomationStatus;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  feasibility_score: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_savings: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  estimated_cost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  roi_percentage: number;

  @Column({ type: 'int', default: 0 })
  payback_months: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  time_savings_per_case: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost_savings_per_case: number;

  @Column({ type: 'jsonb', nullable: true })
  target_activities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  implementation_plan: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  risks: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
