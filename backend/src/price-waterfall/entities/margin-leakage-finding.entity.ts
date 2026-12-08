import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PriceWaterfallAnalysis } from './price-waterfall-analysis.entity';

export enum LeakageType {
  UNAPPROVED_DISCOUNT = 'unapproved_discount',
  DUPLICATE_DEDUCTION = 'duplicate_deduction',
  MISSED_REBATE = 'missed_rebate',
  PRICE_OVERRIDE_CREEP = 'price_override_creep',
  PAYMENT_TERMS_DRIFT = 'payment_terms_drift',
  FREIGHT_ABSORPTION = 'freight_absorption',
  UNAUTHORIZED_CREDIT_MEMO = 'unauthorized_credit_memo',
  PRICING_DATA_ERROR = 'pricing_data_error',
  OFF_INVOICE_CREEP = 'off_invoice_creep',
}

export enum LeakageSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum LeakageFindingStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RECOVERED = 'recovered',
  WRITTEN_OFF = 'written_off',
  FALSE_POSITIVE = 'false_positive',
}

@Entity('margin_leakage_findings')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'leakageType'])
@Index(['analysisId'])
export class MarginLeakageFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  analysisId: string;

  @ManyToOne(() => PriceWaterfallAnalysis, (analysis) => analysis.findings, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'analysisId' })
  analysis: PriceWaterfallAnalysis;

  @Column({ type: 'enum', enum: LeakageType })
  leakageType: LeakageType;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', nullable: true })
  rootCause: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amountAtRisk: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  recoveredAmount: number;

  @Column({ type: 'enum', enum: LeakageSeverity, default: LeakageSeverity.MEDIUM })
  severity: LeakageSeverity;

  @Column({ type: 'enum', enum: LeakageFindingStatus, default: LeakageFindingStatus.OPEN })
  @Index()
  status: LeakageFindingStatus;

  @Column({ type: 'varchar', nullable: true })
  customerName: string;

  @Column({ type: 'varchar', nullable: true })
  productName: string;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  detectedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
