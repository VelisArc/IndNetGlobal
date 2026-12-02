import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { DriverMode } from '../cost-allocation-math.util';

export enum CostPoolStatus {
  DRAFT = 'draft',
  ALLOCATED = 'allocated',
  POSTED = 'posted',
  CANCELLED = 'cancelled',
}

export enum AllocationRunStatus {
  DRAFT = 'draft',
  APPROVED = 'approved',
  POSTED = 'posted',
  VOID = 'void',
}

@Entity('cost_pools')
@Index(['organization_id', 'period_key'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'code'], { unique: true })
export class CostPool {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 64 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 20 })
  period_key: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  total_amount: number;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-enum', enum: CostPoolStatus, default: CostPoolStatus.DRAFT })
  status: CostPoolStatus;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  frequency: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cost_allocation_rules')
@Index(['organization_id', 'pool_id'])
export class CostAllocationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  pool_id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  driver_mode: DriverMode;

  @Column({ type: 'varchar', length: 40 })
  source_type: string;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cost_allocation_runs')
@Index(['organization_id', 'pool_id'])
@Index(['organization_id', 'status'])
export class AllocationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  pool_id: string;

  @Column({ type: 'uuid', nullable: true })
  rule_id: string;

  @Column({ type: 'varchar', length: 20 })
  period_key: string;

  @Column({ type: 'simple-enum', enum: AllocationRunStatus, default: AllocationRunStatus.DRAFT })
  status: AllocationRunStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  total_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  allocated_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  residual: number;

  @Column({ type: 'varchar', length: 16 })
  allocation_hash: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @Column({ type: Date, nullable: true })
  posted_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cost_allocation_lines')
@Index(['organization_id', 'run_id'])
@Index(['organization_id', 'target_id'])
export class AllocationLineEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  run_id: string;

  @Column({ type: 'varchar', length: 40 })
  target_type: string;

  @Column({ type: 'varchar', length: 64 })
  target_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  target_label: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  driver_value: number;

  @Column({ type: 'int', default: 0 })
  share_bps: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount: number;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('cost_center_budgets')
@Index(['organization_id', 'center_code', 'period_key'], { unique: true })
export class CostCenterBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'varchar', length: 64 })
  center_code: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  center_name: string;

  @Column({ type: 'varchar', length: 20 })
  period_key: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  budget_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  actual_amount: number;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cost_allocation_events')
@Index(['organization_id', 'run_id'])
export class CostAllocationEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  pool_id: string;

  @Column({ type: 'uuid', nullable: true })
  run_id: string;

  @Column({ type: 'varchar', length: 80 })
  action: string;

  @Column({ type: 'uuid', nullable: true })
  actor_user_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
