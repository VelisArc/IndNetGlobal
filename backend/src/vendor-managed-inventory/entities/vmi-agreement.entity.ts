import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VMI_AGREEMENT_STATUSES = [
  'draft',
  'active',
  'suspended',
  'terminated',
] as const;
export type VmiAgreementStatus = (typeof VMI_AGREEMENT_STATUSES)[number];

export const VMI_OWNERSHIP_MODELS = [
  'consignment',
  'vendor_owned',
  'customer_owned',
] as const;
export type VmiOwnershipModel = (typeof VMI_OWNERSHIP_MODELS)[number];

/** Contract under which a supplier owns or manages stock at a customer site. */
@Entity('vmi_agreements')
@Check(
  'CHK_vmi_agreement_status',
  "status IN ('draft','active','suspended','terminated')",
)
@Check(
  'CHK_vmi_agreement_ownership',
  "ownership_model IN ('consignment','vendor_owned','customer_owned')",
)
@Check('CHK_vmi_agreement_limits', 'max_stock_qty >= min_stock_qty')
@Check('CHK_vmi_agreement_lead_time', 'lead_time_days >= 0')
@Index('UQ_vmi_agreement_code', ['organization_id', 'agreement_code'], {
  unique: true,
})
@Index('IDX_vmi_agreement_org_status', ['organization_id', 'status', 'created_at'])
export class VmiAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  agreement_code: string;

  @Column({ length: 240 })
  title: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 240, default: '' })
  supplier_name: string;

  @Column({ length: 120, default: 'MAIN' })
  site_code: string;

  @Column({ length: 240, default: '' })
  site_name: string;

  @Column({ type: 'varchar', length: 20, default: 'consignment' })
  ownership_model: VmiOwnershipModel;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: VmiAgreementStatus;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  min_stock_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  max_stock_qty: number;

  @Column({ type: 'integer', default: 7 })
  lead_time_days: number;

  @Column({ type: 'integer', default: 30 })
  review_cycle_days: number;

  @Column({ type: 'boolean', default: false })
  auto_replenishment: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tax_rate_pct: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
