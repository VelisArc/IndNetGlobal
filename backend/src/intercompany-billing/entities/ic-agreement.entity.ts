import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IC_PRICING_METHODS = [
  'cost_plus',
  'market_based',
  'negotiated',
  'resale_minus',
] as const;
export type IcPricingMethod = (typeof IC_PRICING_METHODS)[number];

export const IC_AGREEMENT_STATUSES = [
  'draft',
  'active',
  'suspended',
  'terminated',
] as const;
export type IcAgreementStatus = (typeof IC_AGREEMENT_STATUSES)[number];

/** Governing transfer-pricing agreement between two legal entities. */
@Entity('ic_agreements')
@Check(
  'CHK_ic_agreement_status',
  "status IN ('draft','active','suspended','terminated')",
)
@Check(
  'CHK_ic_agreement_method',
  "pricing_method IN ('cost_plus','market_based','negotiated','resale_minus')",
)
@Check('CHK_ic_agreement_markup', 'markup_pct >= 0 AND markup_pct <= 500')
@Index('UQ_ic_agreement_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_ic_agreement_org_status', ['organization_id', 'status'])
export class IcAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 120 })
  seller_entity: string;

  @Column({ length: 120 })
  buyer_entity: string;

  @Column({ type: 'varchar', length: 20, default: 'cost_plus' })
  pricing_method: IcPricingMethod;

  /** Percentage applied on top of cost for the cost-plus method. */
  @Column({ type: 'numeric', precision: 8, scale: 2, default: 0 })
  markup_pct: number;

  @Column({ length: 8, default: 'INR' })
  currency: string;

  /** Percentage of the final price that is tax/VAT. */
  @Column({ type: 'numeric', precision: 8, scale: 2, default: 0 })
  tax_pct: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: IcAgreementStatus;

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
