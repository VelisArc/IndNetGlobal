import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CustomerChurn } from './customer-churn.entity';
import { CustomerHealthSnapshot } from './customer-health.entity';
import { CustomerSuccessPlan } from './customer-success-plan.entity';

export const CUSTOMER_SEGMENTS = [
  'enterprise',
  'mid_market',
  'small_business',
  'startup',
  'strategic',
  'churn_risk',
] as const;

export const CUSTOMER_STATUSES = [
  'prospect',
  'active',
  'onboarding',
  'at_risk',
  'churned',
  'inactive',
] as const;

export const CUSTOMER_HEALTH = ['healthy', 'at_risk', 'critical', 'unknown'] as const;

export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];
export type CustomerHealth = (typeof CUSTOMER_HEALTH)[number];

@Entity('cs_customers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'segment'])
@Index(['organization_id', 'health_score'])
export class Customer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 80 })
  customer_number: string;

  @Column({ type: 'varchar', length: 200 })
  company_name: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  website: string | null;

  @Column({ type: 'varchar', length: 60, default: 'enterprise' })
  segment: CustomerSegment;

  @Column({ type: 'varchar', length: 30, default: 'prospect' })
  status: CustomerStatus;

  @Column({ type: 'varchar', length: 20, default: 'unknown' })
  health_score: CustomerHealth;

  @Column({ type: 'int', default: 0 })
  health_value: number;

  @Column({ type: 'varchar', length: 160, nullable: true })
  owner: string | null;

  @Column({ type: 'varchar', length: 240, nullable: true })
  owner_email: string | null;

  @Column({ type: 'varchar', length: 240, nullable: true })
  primary_contact_email: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  primary_contact_phone: string | null;

  @Column({ type: 'text', default: '' })
  address: string;

  @Column({ type: 'text', default: '' })
  industry: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  annual_revenue: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  lifetime_value: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  monthly_recurring_revenue: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  contract_value: number;

  @Column({ type: Date, nullable: true })
  contract_start_date: Date | null;

  @Column({ type: Date, nullable: true })
  contract_end_date: Date | null;

  @Column({ type: Date, nullable: true })
  last_activity_date: Date | null;

  @Column({ type: Date, nullable: true })
  last_contact_date: Date | null;

  @Column({ type: 'int', default: 0 })
  open_support_tickets: number;

  @Column({ type: 'int', default: 0 })
  nps_score: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'boolean', default: false })
  is_key_account: boolean;

  @Column({ type: 'text', default: '' })
  custom_attributes: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  created_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  updated_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @Column({ name: 'interactions', type: 'jsonb', nullable: true })
  interactions: any;

  @OneToMany(() => CustomerChurn, (churn) => churn.customer)
  churnCases: CustomerChurn[];

  @OneToMany(() => CustomerHealthSnapshot, (snapshot) => snapshot.customer)
  healthSnapshots: CustomerHealthSnapshot[];

  @OneToMany(() => CustomerSuccessPlan, (plan) => plan.customer)
  successPlans: CustomerSuccessPlan[];
}
