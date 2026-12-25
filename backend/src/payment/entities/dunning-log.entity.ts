import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('payment_dunning_history')
@Index('IDX_payment_dunning_hist_org_created', ['organization_id', 'created_at'])
@Index('IDX_payment_dunning_hist_invoice', ['organization_id', 'invoice_id'])
export class DunningLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  run_id: string;

  @Column('uuid')
  invoice_id: string;

  @Column({ length: 100 })
  invoice_number: string;

  @Column({ length: 300, nullable: true })
  supplier_name: string;

  @Column({ length: 30 })
  level: string; // reminder, first_notice, second_notice, final_notice

  @Column('int')
  days_overdue: number;

  @Column('decimal', { precision: 15, scale: 2 })
  amount_remaining: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('int', { default: 0 })
  notified_count: number;

  @Column('uuid', { nullable: true })
  triggered_by: string;

  @CreateDateColumn()
  created_at: Date;
}
