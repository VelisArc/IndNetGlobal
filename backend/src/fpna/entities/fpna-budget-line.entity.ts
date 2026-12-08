import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { FpnaPlan } from './fpna-plan.entity';

export enum FpnaCategory {
  REVENUE = 'revenue',
  COGS = 'cogs',
  OPEX = 'opex',
  CAPEX = 'capex',
  PAYROLL = 'payroll',
  MARKETING = 'marketing',
  OTHER = 'other',
}

export enum VarianceStatus {
  FAVORABLE = 'favorable',
  UNFAVORABLE = 'unfavorable',
  ON_TRACK = 'on_track',
}

export const REVENUE_CATEGORIES: FpnaCategory[] = [FpnaCategory.REVENUE];

@Entity('fpna_budget_lines')
@Index(['organizationId', 'planId'])
@Index(['organizationId', 'costCenter'])
export class FpnaBudgetLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  planId: string;

  @ManyToOne(() => FpnaPlan, (p) => p.budgetLines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: FpnaPlan;

  @Column({ type: 'enum', enum: FpnaCategory, default: FpnaCategory.OPEX })
  category: FpnaCategory;

  @Column()
  costCenter: string;

  @Column({ nullable: true })
  accountCode: string;

  @Column()
  period: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  budgetAmount: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  actualAmount: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  varianceAmount: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  variancePercent: number;

  @Column({ type: 'enum', enum: VarianceStatus, default: VarianceStatus.ON_TRACK })
  varianceStatus: VarianceStatus;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  forecastAmount: number;

  @Column({ nullable: true })
  owner: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
