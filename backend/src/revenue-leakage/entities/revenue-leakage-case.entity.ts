import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { RevenueLeakageLineItem } from './revenue-leakage-line-item.entity';

export enum RevenueLeakageType {
  UNBILLED_REVENUE = 'unbilled_revenue',
  UNDERBILLED_REVENUE = 'underbilled_revenue',
  DUPLICATE_BILLING = 'duplicate_billing',
  MISSING_INVOICE = 'missing_invoice',
  PRICING_DISCREPANCY = 'pricing_discrepancy',
  CONTRACT_LEAKAGE = 'contract_leakage',
  DISCOUNT_ABUSE = 'discount_abuse',
  CREDIT_MEMO_LEAKAGE = 'credit_memo_leakage',
  RETURN_LEAKAGE = 'return_leakage',
  EXPIRED_CONTRACT = 'expired_contract',
}

export enum RevenueLeakageStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  CONFIRMED = 'confirmed',
  RECOVERED = 'recovered',
  WRITTEN_OFF = 'written_off',
  FALSE_POSITIVE = 'false_positive',
}

export enum RevenueLeakageSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('revenue_leakage_cases')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'leakageType'])
@Index(['organizationId', 'severity'])
@Index(['organizationId', 'caseNumber'], { unique: true })
@Index(['organizationId', 'detectedAt'])
export class RevenueLeakageCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  caseNumber: string;

  @Column({ type: 'enum', enum: RevenueLeakageType })
  @Index()
  leakageType: RevenueLeakageType;

  @Column({ type: 'enum', enum: RevenueLeakageStatus, default: RevenueLeakageStatus.OPEN })
  @Index()
  status: RevenueLeakageStatus;

  @Column({ type: 'enum', enum: RevenueLeakageSeverity, default: RevenueLeakageSeverity.MEDIUM })
  @Index()
  severity: RevenueLeakageSeverity;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  estimatedLeakageAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  recoveredAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  confirmedLeakageAmount: number;

  @Column({ type: 'text', nullable: true })
  customerId: string;

  @Column({ type: 'text', nullable: true })
  customerName: string;

  @Column({ type: 'text', nullable: true })
  contractId: string;

  @Column({ type: 'text', nullable: true })
  contractName: string;

  @Column({ type: 'text', nullable: true })
  invoiceId: string;

  @Column({ type: 'text', nullable: true })
  invoiceNumber: string;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  assignedToId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignedToId' })
  assignedTo: User;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  @Index()
  detectedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date;

  @Column({ type: 'text', nullable: true })
  rootCause: string;

  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => RevenueLeakageLineItem, (item) => item.case, { cascade: true })
  lineItems: RevenueLeakageLineItem[];
}
