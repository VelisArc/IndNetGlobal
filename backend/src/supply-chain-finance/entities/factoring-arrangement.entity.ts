import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum ArrangementStatus {
  DRAFT = 'draft',
  NEGOTIATING = 'negotiating',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  EXPIRED = 'expired',
  TERMINATED = 'terminated',
}

export enum FactoringType {
  RECOURSE = 'recourse',
  NON_RECOURSE = 'non_recourse',
  REVERSE_FACTORING = 'reverse_factoring',
  CONFIRMING = 'confirming',
  FORFAITING = 'forfaiting',
}

@Entity('factoring_arrangements')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class FactoringArrangement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  type: FactoringType;

  @Column({ type: 'varchar', length: 50, default: ArrangementStatus.DRAFT })
  status: ArrangementStatus;

  @Column({ length: 200, nullable: true })
  factorName: string;

  @Column({ type: Date, nullable: true })
  startDate: Date;

  @Column({ type: Date, nullable: true })
  endDate: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  facilityLimit: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  utilizedAmount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  terms: {
    advanceRate?: number;
    discountRate?: number;
    fees?: any;
    daysToPayment?: number;
    minimumInvoice?: number;
    maximumInvoice?: number;
    eligibleCurrencies?: string[];
    eligibleCountries?: string[];
    concentrationLimits?: any;
    creditApprovalProcess?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  performance: {
    totalInvoicesFactored?: number;
    totalAmountFactored?: number;
    totalFeesPaid?: number;
    avgDaysToFunding?: number;
    defaultRate?: number;
    disputesCount?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  compliance: {
    documentation?: string[];
    kycCompleted?: boolean;
    legalReview?: boolean;
    regulatoryApprovals?: any[];
    lastReviewDate?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
