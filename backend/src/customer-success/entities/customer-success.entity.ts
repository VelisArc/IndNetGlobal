import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum CustomerHealthScore {
  HEALTHY = 'healthy',
  AT_RISK = 'at_risk',
  CHURN_RISK = 'churn_risk',
  CRITICAL = 'critical',
}

export enum CustomerSuccessStage {
  ONBOARDING = 'onboarding',
  ADOPTION = 'adoption',
  EXPANSION = 'expansion',
  RENEWAL = 'renewal',
  CHURNED = 'churned',
}

export enum SuccessTaskStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
}

export enum HealthCheckType {
  NPS = 'nps',
  CSAT = 'csat',
  CES = 'ces',
  PRODUCT_USAGE = 'product_usage',
  SUPPORT_TICKETS = 'support_tickets',
  PAYMENT_HISTORY = 'payment_history',
  ENGAGEMENT = 'engagement',
  CUSTOM = 'custom',
}

@Entity('cs_customer_health')
@Index(['organization_id', 'customer_id'], { unique: true })
@Index(['organization_id', 'health_score'])
@Index(['organization_id', 'stage'])
export class CustomerHealth {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_id', type: 'varchar', length: 200 })
  customer_id: string;

  @Column({ name: 'customer_name', type: 'varchar', length: 255, nullable: true })
  customer_name: string | null;

  @Column({
    name: 'health_score',
    type: 'simple-enum',
    enum: CustomerHealthScore,
    default: CustomerHealthScore.HEALTHY,
  })
  health_score: CustomerHealthScore;

  @Column({ name: 'score_value', type: 'int', default: 100, comment: '0-100' })
  score_value: number;

  @Column({
    name: 'stage',
    type: 'simple-enum',
    enum: CustomerSuccessStage,
    default: CustomerSuccessStage.ONBOARDING,
  })
  stage: CustomerSuccessStage;

  @Column({ name: 'arr', type: 'decimal', precision: 14, scale: 2, default: 0 })
  arr: number;

  @Column({ name: 'mrr', type: 'decimal', precision: 14, scale: 2, default: 0 })
  mrr: number;

  @Column({ name: 'ltv', type: 'decimal', precision: 14, scale: 2, default: 0 })
  ltv: number;

  @Column({ name: 'churn_probability', type: 'decimal', precision: 5, scale: 2, default: 0 })
  churn_probability: number;

  @Column({ name: 'last_contact_date', type: Date, nullable: true })
  last_contact_date: Date | null;

  @Column({ name: 'next_contact_date', type: Date, nullable: true })
  next_contact_date: Date | null;

  @Column({ name: 'csm_id', type: 'varchar', length: 100, nullable: true })
  csm_id: string | null;

  @Column({ name: 'csm_name', type: 'varchar', length: 255, nullable: true })
  csm_name: string | null;

  @Column({ name: 'health_factors', type: 'simple-json', default: '{}' })
  health_factors: Record<string, any>;

  @Column({ name: 'risk_factors', type: 'simple-json', default: '[]' })
  risk_factors: string[];

  @Column({ name: 'opportunities', type: 'simple-json', default: '[]' })
  opportunities: string[];

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('cs_success_tasks')
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assigned_to'])
@Index(['organization_id', 'due_date'])
export class SuccessTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_id', type: 'varchar', length: 200 })
  customer_id: string;

  @Column({ name: 'customer_name', type: 'varchar', length: 255, nullable: true })
  customer_name: string | null;

  @Column({ name: 'title', type: 'varchar', length: 500 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'task_type', type: 'varchar', length: 100 })
  task_type: string;

  @Column({
    name: 'status',
    type: 'simple-enum',
    enum: SuccessTaskStatus,
    default: SuccessTaskStatus.PENDING,
  })
  status: SuccessTaskStatus;

  @Column({ name: 'priority', type: 'varchar', length: 20, default: 'medium' })
  priority: string;

  @Column({ name: 'assigned_to', type: 'varchar', length: 100, nullable: true })
  assigned_to: string | null;

  @Column({ name: 'assigned_to_name', type: 'varchar', length: 255, nullable: true })
  assigned_to_name: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  due_date: Date | null;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ name: 'completion_notes', type: 'text', nullable: true })
  completion_notes: string | null;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('cs_health_checks')
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'check_type'])
@Index(['organization_id', 'created_at'])
export class HealthCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_id', type: 'varchar', length: 200 })
  customer_id: string;

  @Column({ name: 'customer_name', type: 'varchar', length: 255, nullable: true })
  customer_name: string | null;

  @Column({
    name: 'check_type',
    type: 'simple-enum',
    enum: HealthCheckType,
  })
  check_type: HealthCheckType;

  @Column({ name: 'score', type: 'int', comment: '0-100' })
  score: number;

  @Column({ name: 'max_score', type: 'int', default: 100 })
  max_score: number;

  @Column({ name: 'responses', type: 'simple-json', default: '{}' })
  responses: Record<string, any>;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'conducted_by', type: 'varchar', length: 100, nullable: true })
  conducted_by: string | null;

  @Column({ name: 'conducted_by_name', type: 'varchar', length: 255, nullable: true })
  conducted_by_name: string | null;

  @Column({ name: 'check_date', type: Date })
  check_date: Date;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
