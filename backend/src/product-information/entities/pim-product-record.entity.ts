import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PIM_PRODUCT_STATUSES = [
  'draft',
  'in_review',
  'approved',
  'published',
  'archived',
] as const;
export type PimProductStatus = (typeof PIM_PRODUCT_STATUSES)[number];

export const PIM_TRANSITIONS: Record<PimProductStatus, PimProductStatus[]> = {
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'approved', 'archived'],
  approved: ['published', 'draft', 'archived'],
  published: ['draft', 'archived'],
  archived: [],
};

/** Single source of truth for a SKU before it is syndicated to any channel. */
@Entity('pim_product_records')
@Check(
  'CHK_pim_product_status',
  "status IN ('draft','in_review','approved','published','archived')",
)
@Check('CHK_pim_product_price', 'base_price >= 0 AND completeness_score >= 0 AND completeness_score <= 100')
@Index('UQ_pim_product_sku', ['organization_id', 'sku'], { unique: true })
@Index('IDX_pim_product_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_pim_product_category', ['organization_id', 'category_code'])
export class PimProductRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  sku: string;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 160, default: '' })
  brand: string;

  @Column({ length: 120, default: '' })
  category_code: string;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: PimProductStatus;

  @Column({ type: 'simple-json', default: '{}' })
  attributes: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  variants: Array<Record<string, unknown>>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  completeness_score: number;

  @Column({ length: 2, default: 'F' })
  quality_grade: string;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  base_price: number;

  @Column({ type: 'integer', default: 0 })
  media_count: number;

  @Column('uuid', { nullable: true })
  approved_by: string | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ nullable: true })
  published_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
