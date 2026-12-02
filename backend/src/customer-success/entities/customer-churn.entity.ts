import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from './customer.entity';

export const CHURN_RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type ChurnRiskLevel = (typeof CHURN_RISK_LEVELS)[number];

export const CHURN_STATUSES = [
  'identified',
  'in_progress',
  'mitigated',
  'churned',
  'retained',
  'dismissed',
] as const;
export type ChurnStatus = (typeof CHURN_STATUSES)[number];

@Entity('cs_customer_churn')
@Index(['customer_id'])
@Index(['status'])
@Index(['risk_level'])
export class CustomerChurn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  customer_id: string;

  @Column({ type: 'varchar', length: 60 })
  churn_case_number: string;

  @Column({ type: 'varchar', length: 200 })
  reason: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'low' })
  risk_level: ChurnRiskLevel;

  @Column({ type: 'varchar', length: 30, default: 'identified' })
  status: ChurnStatus;

  @Column({ type: Date, nullable: true })
  identified_date: Date | null;

  @Column({ type: Date, nullable: true })
  target_retention_date: Date | null;

  @Column({ type: Date, nullable: true })
  resolved_date: Date | null;

  @Column({ type: 'text', default: '' })
  retention_plan: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  estimated_loss: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  recovered_value: number;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: 'text', default: '' })
  lessons_learned: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  owner: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Customer, (customer) => customer.churnCases, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;
}
