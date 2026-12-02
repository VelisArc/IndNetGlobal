import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RevenueContract } from './revenue-contract.entity';
import { RevenueRecognitionSchedule } from './revenue-recognition-schedule.entity';

export const PERFORMANCE_OBLIGATION_TYPE = [
  'goods',
  'services',
  'subscription',
  'license',
  'maintenance',
  'support',
  'other',
] as const;
export type PerformanceObligationType = (typeof PERFORMANCE_OBLIGATION_TYPE)[number];

export const RECOGNITION_METHOD = [
  'point_in_time',
  'over_time',
  'milestone',
  'output_method',
  'input_method',
  'straight_line',
  'usage_based',
] as const;
export type RecognitionMethod = (typeof RECOGNITION_METHOD)[number];

export interface PerformanceObligationAllocation {
  allocated_price: number;
  standalone_price: number;
  discount_allocated: number;
  allocation_method: string;
}

export interface PerformanceObligationProgress {
  percentage_complete: number;
  units_delivered: number;
  units_total: number;
  last_measured_at: string | null;
  measure_method: string;
}

@Entity('revenue_performance_obligations')
@Check(
  'CHK_revenue_po_type',
  "type IN ('goods','services','subscription','license','maintenance','support','other')",
)
@Check(
  'CHK_revenue_po_recognition_method',
  "recognition_method IN ('point_in_time','over_time','milestone','output_method','input_method','straight_line','usage_based')",
)
@Index('IDX_revenue_po_contract', ['contract_id'])
@Index('IDX_revenue_po_org_status', ['organization_id', 'status', 'created_at'])
export class RevenuePerformanceObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  contract_id: string;

  @Column({ length: 200 })
  obligation_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  type: PerformanceObligationType;

  @Column({ type: 'varchar', length: 40 })
  recognition_method: RecognitionMethod;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  transaction_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  standalone_selling_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  allocated_transaction_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  recognized_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  deferred_revenue: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  unbilled_revenue: number;

  @Column({ length: 24, default: 'pending' })
  status: string;

  @Column({ type: 'simple-json', default: '{}' })
  allocation: PerformanceObligationAllocation;

  @Column({ type: 'simple-json', default: '{}' })
  progress: PerformanceObligationProgress;

  @Column({ type: Date, nullable: true })
  start_date: string | null;

  @Column({ type: Date, nullable: true })
  end_date: string | null;

  @Column({ type: Date, nullable: true })
  completion_date: string | null;

  @Column({ type: Date, nullable: true })
  recognition_start_date: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  criteria: Record<string, unknown>;

  @Column({ default: 0 })
  sequence: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => RevenueContract, (c) => c.performance_obligations)
  @JoinColumn({ name: 'contract_id' })
  contract: RevenueContract;

  @OneToMany(
    () => RevenueRecognitionSchedule,
    (rs) => rs.performance_obligation,
    { cascade: true },
  )
  recognition_schedules: RevenueRecognitionSchedule[];
}
