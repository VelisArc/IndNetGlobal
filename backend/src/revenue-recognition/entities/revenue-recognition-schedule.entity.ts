import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  JoinColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RevenuePerformanceObligation } from './revenue-performance-obligation.entity';

export const RECOGNITION_STATUS = [
  'pending',
  'recognized',
  'reversed',
  'adjusted',
  'deferred',
] as const;
export type RecognitionStatus = (typeof RECOGNITION_STATUS)[number];

export interface RecognitionEvent {
  event_id: string;
  event_type: 'recognition' | 'reversal' | 'adjustment';
  amount: number;
  event_date: string;
  reason: string;
  reference: string;
}

@Entity('revenue_recognition_schedules')
@Check(
  'CHK_revenue_recognition_status',
  "status IN ('pending','recognized','reversed','adjusted','deferred')",
)
@Index('IDX_revenue_recognition_po', ['performance_obligation_id'])
@Index('IDX_revenue_recognition_org_date', [
  'organization_id',
  'recognition_date',
])
export class RevenueRecognitionSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  performance_obligation_id: string;

  @Column({ length: 100 })
  schedule_number: string;

  @Column({ type: Date })
  recognition_date: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  recognized_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  reversed_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net_amount: number;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: RecognitionStatus;

  @Column({ type: 'simple-json', default: '[]' })
  events: RecognitionEvent[];

  @Column({ length: 100, nullable: true })
  invoice_id: string | null;

  @Column({ length: 100, nullable: true })
  invoice_number: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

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

  @ManyToOne(() => RevenuePerformanceObligation, (po) => po.recognition_schedules)
  @JoinColumn({ name: 'performance_obligation_id' })
  performance_obligation: RevenuePerformanceObligation;
}
