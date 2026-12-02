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

export const SUCCESS_PLAN_STATUSES = ['draft', 'active', 'completed', 'paused', 'cancelled'] as const;
export type SuccessPlanStatus = (typeof SUCCESS_PLAN_STATUSES)[number];

@Entity('cs_customer_success_plans')
@Index(['customer_id'])
@Index(['status'])
export class CustomerSuccessPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  customer_id: string;

  @Column({ type: 'varchar', length: 60 })
  plan_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'draft',
  })
  status: SuccessPlanStatus;

  @Column({ type: Date, nullable: true })
  start_date: Date | null;

  @Column({ type: Date, nullable: true })
  target_date: Date | null;

  @Column({ type: Date, nullable: true })
  completed_date: Date | null;

  @Column({ type: 'int', default: 0 })
  progress_percent: number;

  @Column({ type: 'text', default: '' })
  objectives: string;

  @Column({ type: 'text', default: '' })
  success_criteria: string;

  @Column({ type: 'text', default: '' })
  owner: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Customer, (customer) => customer.successPlans, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;
}
