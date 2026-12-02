import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PACKAGING_LEVELS = [
  'primary',
  'secondary',
  'tertiary',
  'unit_load',
] as const;
export type PackagingLevel = (typeof PACKAGING_LEVELS)[number];

export const PACKAGING_SPEC_STATUSES = [
  'draft',
  'review',
  'approved',
  'active',
  'obsolete',
] as const;
export type PackagingSpecStatus = (typeof PACKAGING_SPEC_STATUSES)[number];

/** An engineered packaging specification for one product at one hierarchy level. */
@Entity('pk_specs')
@Check(
  'CHK_pk_spec_level',
  "level IN ('primary','secondary','tertiary','unit_load')",
)
@Check(
  'CHK_pk_spec_status',
  "status IN ('draft','review','approved','active','obsolete')",
)
@Check('CHK_pk_spec_dimensions', 'length_mm >= 0 AND width_mm >= 0 AND height_mm >= 0')
@Check('CHK_pk_spec_weights', 'net_weight_g >= 0 AND gross_weight_g >= 0')
@Check('CHK_pk_spec_units', 'units_per_case >= 0 AND cases_per_pallet >= 0')
@Check('CHK_pk_spec_cost', 'cost_per_unit >= 0')
@Check('CHK_pk_spec_recycled', 'recycled_content_target_pct >= 0 AND recycled_content_target_pct <= 100')
@Check('CHK_pk_spec_version', 'version >= 1')
@Index('UQ_pk_spec_code', ['organization_id', 'spec_code'], { unique: true })
@Index('IDX_pk_spec_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_pk_spec_org_product', ['organization_id', 'product_id', 'level'])
@Index('IDX_pk_spec_org_level', ['organization_id', 'level'])
export class PackagingSpec {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Server-generated business key: PKG-YYYYMMDD-NNNN. */
  @Column({ length: 40 })
  spec_code: string;

  /** Owning level above this one (primary → secondary → tertiary → unit load). */
  @Column('uuid', { nullable: true })
  parent_spec_id: string | null;

  @Column('uuid', { nullable: true })
  product_id: string | null;

  @Column({ length: 200, default: '' })
  product_name: string;

  /** Category used to match applicable regulation rules. */
  @Column({ length: 120, default: '' })
  product_category: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ type: 'varchar', length: 16, default: 'primary' })
  level: PackagingLevel;

  /** Material ids (pk_materials.id) referenced by this specification. */
  @Column({ type: 'jsonb', default: [] })
  material_ids: string[];

  /** Markets the specification is released into, e.g. EU, US, IN. */
  @Column({ type: 'simple-array', default: '' })
  markets: string[];

  /** Regulation rule codes with objective evidence attached to the spec. */
  @Column({ type: 'simple-array', default: '' })
  evidence_codes: string[];

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  length_mm: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  width_mm: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  height_mm: number;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  net_weight_g: number;

  @Column({ type: 'decimal', precision: 14, scale: 3, default: 0 })
  gross_weight_g: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost_per_unit: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'integer', default: 0 })
  units_per_case: number;

  @Column({ type: 'integer', default: 0 })
  cases_per_pallet: number;

  @Column({ type: 'boolean', default: false })
  food_contact: boolean;

  @Column({ type: 'boolean', default: false })
  child_resistant: boolean;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recycled_content_target_pct: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: PackagingSpecStatus;

  @Column({ type: 'integer', default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: Date, nullable: true })
  effective_date: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
