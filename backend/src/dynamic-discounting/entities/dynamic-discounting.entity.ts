import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type DiscountProgramStatus = 'active' | 'paused' | 'closed';
export type DiscountOfferStatus =
  | 'offered'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'paid'
  | 'void';

/**
 * An early-payment discount program. Offers are computed from invoice due
 * dates using the program's discount curve and budget constraints.
 */
@Entity('discount_programs')
@Index(['organization_id', 'status'])
export class DiscountProgram {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 8, default: 'INR' })
  currency: string;

  /** Minimum annualised return the buyer will accept. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 12 })
  min_annualized_return: number;

  /** Discount percentage boundaries applied to generated offers. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0.5 })
  min_discount_pct: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 8 })
  max_discount_pct: number;

  @Column({ type: 'int', default: 1 })
  min_days_early: number;

  @Column({ type: 'int', default: 90 })
  max_days_early: number;

  /** 'all' or 'listed' (see supplier_ids). */
  @Column({ type: 'varchar', length: 20, default: 'all' })
  applies_to: 'all' | 'listed';

  @Column({ type: 'simple-json', default: '[]' })
  supplier_ids: string[];

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  budget: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  budget_used: number;

  @Column({ type: 'varchar', length: 120, nullable: true })
  funding_source: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: DiscountProgramStatus;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/**
 * A take-it-or-leave-it discount offer presented to a supplier against an
 * invoice. `effective_apr` is the buyer's annualised return if the supplier
 * accepts and the buyer pays on `pay_by_date`.
 */
@Entity('discount_offers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'invoice_number'])
export class DiscountOffer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  program_id: string;

  @ManyToOne(() => DiscountProgram)
  @JoinColumn({ name: 'program_id' })
  program: DiscountProgram;

  @Column({ type: 'varchar', length: 36, nullable: true })
  supplier_id: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  supplier_name: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  invoice_id: string | null;

  @Column({ type: 'varchar', length: 100 })
  invoice_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  invoice_amount: number;

  @Column({ type: Date })
  invoice_date: string;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: 'int', default: 0 })
  days_early: number;

  @Column({ type: 'varchar', length: 20, default: 'dynamic' })
  offer_type: 'static' | 'dynamic';

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  discount_pct: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  net_amount: number;

  @Column({ type: 'decimal', precision: 6, scale: 2 })
  effective_apr: number;

  @Column({ type: Date })
  pay_by_date: string;

  @Column({ type: 'varchar', length: 20, default: 'offered' })
  status: DiscountOfferStatus;

  @Column({ type: Date })
  offered_at: Date;

  @Column({ type: 'varchar', length: 36, nullable: true })
  decided_by: string | null;

  @Column({ type: Date, nullable: true })
  decided_at: Date | null;

  @Column({ type: Date, nullable: true })
  paid_at: Date | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  payment_reference: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

/** Executed early payment that realised a discount capture. */
@Entity('discount_payments')
@Index(['organization_id', 'offer_id'])
export class DiscountPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  offer_id: string;

  @ManyToOne(() => DiscountOffer)
  @JoinColumn({ name: 'offer_id' })
  offer: DiscountOffer;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount_paid: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  discount_captured: number;

  @Column({ type: 'varchar', length: 60, default: 'bank_transfer' })
  method: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  reference: string | null;

  @Column({ type: Date })
  paid_at: Date;

  @Column({ type: 'varchar', length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}

/** Rolling participation statistics maintained incrementally per supplier. */
@Entity('supplier_discount_profiles')
@Unique('UQ_discount_profile_org_supplier', ['organization_id', 'supplier_id'])
@Index(['organization_id', 'supplier_id'])
export class SupplierDiscountProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 36 })
  supplier_id: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  supplier_name: string;

  @Column({ type: 'int', default: 0 })
  offers_total: number;

  @Column({ type: 'int', default: 0 })
  offers_accepted: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_discount_captured: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  avg_discount_pct: number;

  @Column({ type: Date, nullable: true })
  last_offer_at: Date | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
