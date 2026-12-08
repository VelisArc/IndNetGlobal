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
import { PriceWaterfallAnalysis } from './price-waterfall-analysis.entity';

export enum WaterfallStepType {
  ON_INVOICE_DISCOUNT = 'on_invoice_discount',
  OFF_INVOICE_DEDUCTION = 'off_invoice_deduction',
  PAYMENT_TERMS_IMPACT = 'payment_terms_impact',
  FREIGHT_DEDUCTION = 'freight_deduction',
  VOLUME_REBATE = 'volume_rebate',
  SLOTTING_FEE = 'slotting_fee',
  COOP_ADVERTISING = 'coop_advertising',
  PRICE_OVERRIDE = 'price_override',
  CREDIT_MEMO = 'credit_memo',
  PROMPT_PAYMENT_DISCOUNT = 'prompt_payment_discount',
  OTHER_DEDUCTION = 'other_deduction',
}

@Entity('price_waterfall_steps')
@Index(['organizationId', 'analysisId'])
@Index(['analysisId', 'sequence'])
export class PriceWaterfallStep {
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
  analysisId: string;

  @ManyToOne(() => PriceWaterfallAnalysis, (analysis) => analysis.steps, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'analysisId' })
  analysis: PriceWaterfallAnalysis;

  @Column({ type: 'int' })
  sequence: number;

  @Column({ type: 'enum', enum: WaterfallStepType })
  stepType: WaterfallStepType;

  @Column()
  label: string;

  @Column({ type: 'varchar', nullable: true })
  driver: string;

  @Column({ type: 'varchar', nullable: true })
  referenceDocument: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  cumulativeAmount: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  percentOfList: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
