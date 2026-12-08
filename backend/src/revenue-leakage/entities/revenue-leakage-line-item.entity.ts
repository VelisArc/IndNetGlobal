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
import { RevenueLeakageCase } from './revenue-leakage-case.entity';

export enum LeakageLineItemType {
  UNBILLED_LINE = 'unbilled_line',
  UNDERBILLED_LINE = 'underbilled_line',
  MISSING_INVOICE_LINE = 'missing_invoice_line',
  PRICING_VARIANCE_LINE = 'pricing_variance_line',
  CONTRACT_VARIANCE_LINE = 'contract_variance_line',
  DISCOUNT_VARIANCE_LINE = 'discount_variance_line',
  CREDIT_MEMO_VARIANCE_LINE = 'credit_memo_variance_line',
  RETURN_VARIANCE_LINE = 'return_variance_line',
}

@Entity('revenue_leakage_line_items')
@Index(['organizationId', 'caseId'])
@Index(['caseId', 'lineType'])
export class RevenueLeakageLineItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  caseId: string;

  @ManyToOne(() => RevenueLeakageCase, (c) => c.lineItems, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'caseId' })
  case: RevenueLeakageCase;

  @Column({ type: 'enum', enum: LeakageLineItemType })
  lineType: LeakageLineItemType;

  @Column()
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  expectedAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  actualAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  leakageAmount: number;

  @Column({ type: 'text', nullable: true })
  sourceDocumentId: string;

  @Column({ type: 'text', nullable: true })
  sourceDocumentNumber: string;

  @Column({ type: 'date', nullable: true })
  transactionDate: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
