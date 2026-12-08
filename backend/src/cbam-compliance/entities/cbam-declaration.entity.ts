import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CBAM_GOODS_CATEGORY = [
  'cement',
  'iron_steel',
  'aluminium',
  'fertilizers',
  'electricity',
  'hydrogen',
] as const;
export type CbamGoodsCategory = (typeof CBAM_GOODS_CATEGORY)[number];

export const CBAM_DECLARATION_STATUS = [
  'draft',
  'submitted',
  'verified',
  'adjusted',
  'archived',
] as const;
export type CbamDeclarationStatus = (typeof CBAM_DECLARATION_STATUS)[number];

export interface CbamEmbeddedEmissions {
  direct_tco2_per_tonne: number;
  indirect_tco2_per_tonne: number;
  total_tco2_per_tonne: number;
  methodology: string;
  source: string;
  verified: boolean;
}

@Entity('cbam_declarations')
@Index('IDX_cbam_declarations_org_quarter', ['organization_id', 'quarter'])
@Index('IDX_cbam_declarations_org_status', ['organization_id', 'status'])
@Index('IDX_cbam_declarations_org_category', [
  'organization_id',
  'goods_category',
])
export class CbamDeclaration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  declaration_number: string;

  @Column({ type: 'varchar', length: 24 })
  goods_category: CbamGoodsCategory;

  @Column({ length: 16 })
  cn_code: string;

  @Column({ length: 120 })
  product_description: string;

  @Column({ length: 2 })
  origin_country: string;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  quantity_tonnes: number;

  @Column({ type: 'simple-json', default: '{}' })
  embedded_emissions: CbamEmbeddedEmissions;

  @Column({ type: 'decimal', precision: 16, scale: 3, default: 0 })
  total_embedded_emissions: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0.974 })
  free_allocation_factor: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 80 })
  certificate_price_eur: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  certificates_required: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  estimated_cost_eur: number;

  @Column({ length: 7 })
  quarter: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: CbamDeclarationStatus;

  @Column({ length: 200, nullable: true })
  declarant_name: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamp', nullable: true })
  submitted_at: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
