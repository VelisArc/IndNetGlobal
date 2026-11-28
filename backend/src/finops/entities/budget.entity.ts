import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum BudgetPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CUSTOM = 'custom',
}

export enum BudgetStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  EXCEEDED = 'exceeded',
  CLOSED = 'closed',
  ARCHIVED = 'archived',
}

export enum AlertThreshold {
  FIFTY_PERCENT = 50,
  SEVENTY_FIVE_PERCENT = 75,
  NINETY_PERCENT = 90,
  ONE_HUNDRED_PERCENT = 100,
}

@Entity('finops_budgets')
@Index(['organizationId', 'name'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'periodStart', 'periodEnd'])
export class Budget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column()
  periodStart: Date;

  @Column()
  periodEnd: Date;

  @Column({
    type: 'enum',
    enum: BudgetPeriod,
    default: BudgetPeriod.MONTHLY,
  })
  period: BudgetPeriod;

  @Column({
    type: 'enum',
    enum: BudgetStatus,
    default: BudgetStatus.DRAFT,
  })
  status: BudgetStatus;

  @Column({ type: 'jsonb', default: {} })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', default: [] })
  alertThresholds: AlertThreshold[];

  @Column({ type: 'jsonb', default: [] })
  notifiedThresholds: AlertThreshold[];

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  spentAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  utilizationPercent: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}