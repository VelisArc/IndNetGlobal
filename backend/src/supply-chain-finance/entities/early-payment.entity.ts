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
import { SupplyChainFinanceProgram } from './supply-chain-finance.entity';
import { Organization } from '../../iam/entities/organization.entity';

export enum PaymentStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REVERSED = 'reversed',
  CANCELLED = 'cancelled',
}

@Entity('early_payments')
@Index(['organizationId', 'status'])
@Index(['programId', 'status'])
@Index(['supplierId'])
export class EarlyPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => SupplyChainFinanceProgram, (program) => program.earlyPayments)
  @JoinColumn({ name: 'programId' })
  program: SupplyChainFinanceProgram;

  @Column({ type: 'uuid', nullable: true })
  offerId: string;

  @Column({ type: 'uuid' })
  invoiceId: string;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @Column({ length: 200, nullable: true })
  supplierName: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  paymentAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  invoiceAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  discountAmount: number;

  @Column({ type: 'int' })
  daysEarly: number;

  @Column({ type: 'varchar', length: 50, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Column({ type: Date, nullable: true })
  paymentDate: Date;

  @Column({ type: Date, nullable: true })
  originalDueDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  paymentDetails: {
    method?: string;
    reference?: string;
    bankAccount?: string;
    transactionId?: string;
    gatewayResponse?: any;
    fees?: number;
    currency?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  accounting: {
    glAccount?: string;
    costCenter?: string;
    posted?: boolean;
    postedAt?: string;
    journalEntry?: string;
    discountGlAccount?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  verification: {
    verified?: boolean;
    verifiedBy?: string;
    verifiedAt?: string;
    documents?: string[];
    notes?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  reconciliation: {
    reconciled?: boolean;
    reconciledAt?: string;
    matchedInvoice?: string;
    variance?: number;
    status?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
