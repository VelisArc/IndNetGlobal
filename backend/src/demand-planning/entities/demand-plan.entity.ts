import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { DemandPlanLine } from './demand-plan-line.entity';

export enum DemandPlanStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  ACTIVE = 'active',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum DemandPlanType {
  MASTER = 'master',
  OPERATIONAL = 'operational',
  STRATEGIC = 'strategic',
  TACTICAL = 'tactical',
  CONTINGENCY = 'contingency',
}

@Entity('demand_plans')
@Index(['organization_id', 'plan_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'start_date'])
export class DemandPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  plan_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: DemandPlanType,
    default: DemandPlanType.OPERATIONAL,
  })
  type: DemandPlanType;

  @Column({
    type: 'enum',
    enum: DemandPlanStatus,
    default: DemandPlanStatus.DRAFT,
  })
  status: DemandPlanStatus;

  @Column({ type: 'date' })
  @Index()
  start_date: Date;

  @Column({ type: 'date' })
  end_date: Date;

  @Column({ type: 'int', default: 12 })
  planning_horizon_months: number;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  bucket_size: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  forecast_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_planned_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_confirmed_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_supply_commitment: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  demand_supply_gap: number;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'text', nullable: true })
  assumptions: string;

  @Column({ type: 'text', nullable: true })
  constraints: string;

  @Column({ type: 'jsonb', nullable: true })
  scenarios: Array<{
    name: string;
    description: string;
    probability: number;
    impact: 'high' | 'medium' | 'low';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  kpis: {
    forecast_accuracy?: number;
    fill_rate?: number;
    inventory_turns?: number;
    stockout_rate?: number;
    backorder_rate?: number;
  };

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

  @OneToMany(() => DemandPlanLine, (line) => line.demand_plan)
  lines: DemandPlanLine[];

  // Computed properties
  get is_active(): boolean {
    return this.status === DemandPlanStatus.ACTIVE || this.status === DemandPlanStatus.EXECUTING;
  }

  get duration_months(): number {
    const diffTime = new Date(this.end_date).getTime() - new Date(this.start_date).getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24 * 30));
  }
}