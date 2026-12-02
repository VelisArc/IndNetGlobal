import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * An invoice for API usage / subscription fees.
 */
@Entity('api_invoices')
@Index(['subscription_id'])
@Index(['organization_id', 'status'])
@Index(['due_date'])
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscription_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'amount', type: 'decimal', precision: 18, scale: 2 })
  amount: number;

  @Column({ length: 10 })
  currency: string;

  @Column({ name: 'status', length: 20, default: 'draft' })
  status: string;

  @Column({ name: 'due_date', type: 'timestamptz' })
  due_date: Date;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paid_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
