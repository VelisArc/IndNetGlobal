import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum CloudBudgetScope {
  ACCOUNT = 'account',
  TEAM = 'team',
  COST_CENTER = 'cost_center',
  SERVICE = 'service',
  PROVIDER = 'provider',
}

export enum CloudBudgetStatus {
  ON_TRACK = 'on_track',
  WARNING = 'warning',
  BREACHED = 'breached',
}

export enum CloudBudgetPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
}

@Entity('cloud_budgets')
@Index(['organizationId', 'status'])
export class CloudBudget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: CloudBudgetScope, default: CloudBudgetScope.TEAM })
  scope: CloudBudgetScope;

  @Column({ nullable: true })
  scopeValue: string;

  @Column({ type: 'enum', enum: CloudBudgetPeriod, default: CloudBudgetPeriod.MONTHLY })
  period: CloudBudgetPeriod;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  spent: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 80 })
  thresholdPercent: number;

  @Column({ type: 'enum', enum: CloudBudgetStatus, default: CloudBudgetStatus.ON_TRACK })
  status: CloudBudgetStatus;

  @Column({ type: 'jsonb', nullable: true })
  alertEmails: string[];

  @Column({ nullable: true })
  startDate: Date;

  @Column({ nullable: true })
  endDate: Date;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
