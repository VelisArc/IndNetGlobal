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

export enum OfferStatus {
  GENERATED = 'generated',
  SENT = 'sent',
  VIEWED = 'viewed',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
  PAID = 'paid',
}

@Entity('scf_discount_offers')
@Index(['organizationId', 'status'])
@Index(['programId', 'status'])
@Index(['invoiceId'])
@Index(['expiresAt'])
export class DiscountOffer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  programId: string;

  @ManyToOne(() => SupplyChainFinanceProgram, (program) => program.discountOffers)
  @JoinColumn({ name: 'programId' })
  program: SupplyChainFinanceProgram;

  @Column({ type: 'uuid' })
  invoiceId: string;

  @Column({ type: 'uuid', nullable: true })
  supplierId: string;

  @Column({ length: 200, nullable: true })
  supplierName: string;

  @Column({ length: 100 })
  invoiceNumber: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  invoiceAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  originalAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  discountAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  discountRate: number;

  @Column({ type: 'int' })
  earlyPaymentDays: number;

  @Column({ type: Date, nullable: true })
  originalDueDate: Date;

  @Column({ type: Date, nullable: true })
  earlyPaymentDate: Date;

  @Column({ type: Date, nullable: true })
  expiresAt: Date;

  @Column({ type: 'varchar', length: 50, default: OfferStatus.GENERATED })
  status: OfferStatus;

  @Column({ type: 'simple-json', nullable: true })
  calculation: {
    method?: string;
    annualizedReturn?: number;
    daysSaved?: number;
    effectiveApy?: number;
    breakEvenDays?: number;
    formula?: string;
    assumptions?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  supplierResponse: {
    respondedAt?: string;
    respondedBy?: string;
    accepted?: boolean;
    reason?: string;
    comments?: string;
    counterOffer?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  approval: {
    required?: boolean;
    approvedBy?: string;
    approvedAt?: string;
    status?: string;
    comments?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  payment: {
    paymentId?: string;
    paidAt?: string;
    amount?: number;
    method?: string;
    reference?: string;
    status?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  communication: {
    sentAt?: string;
    channel?: string;
    openedAt?: string;
    linkClicked?: string;
    reminders?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
