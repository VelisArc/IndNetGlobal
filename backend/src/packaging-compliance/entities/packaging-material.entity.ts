import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const MATERIAL_CATEGORIES = [
  'paper',
  'corrugated',
  'plastic',
  'glass',
  'metal',
  'foam',
  'wood',
  'composite',
  'bioplastic',
] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const DISPOSAL_EPR_CATEGORIES = ['A', 'B', 'C', 'D', 'none'] as const;
export type DisposalEprCategory = (typeof DISPOSAL_EPR_CATEGORIES)[number];

/** A substrate used by one or more packaging specifications. */
@Entity('pk_materials')
@Check(
  'CHK_pk_material_category',
  "category IN ('paper','corrugated','plastic','glass','metal','foam','wood','composite','bioplastic')",
)
@Check(
  'CHK_pk_material_epr',
  "disposal_epr_category IN ('A','B','C','D','none')",
)
@Check('CHK_pk_material_recycled', 'recycled_content_pct >= 0 AND recycled_content_pct <= 100')
@Check('CHK_pk_material_density', 'density_g_cm3 >= 0')
@Check('CHK_pk_material_fee', 'disposal_fee_per_tonne >= 0')
@Index('UQ_pk_material_code', ['organization_id', 'material_code'], { unique: true })
@Index('IDX_pk_material_org_category', ['organization_id', 'category', 'created_at'])
@Index('IDX_pk_material_org_supplier', ['organization_id', 'supplier'])
export class PackagingMaterial {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Business key supplied by the requester, unique per organisation. */
  @Column({ length: 60 })
  material_code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'corrugated' })
  category: MaterialCategory;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  recycled_content_pct: number;

  @Column({ type: 'boolean', default: false })
  recyclable: boolean;

  /** True when the substrate is cleared for direct food contact. */
  @Column({ type: 'boolean', default: false })
  food_contact_grade: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  density_g_cm3: number;

  /** Verified embodied emissions of this substrate, kg CO2e per kg. */
  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  emission_factor_kg_co2e_per_kg: number;

  @Column({ type: 'varchar', length: 4, default: 'none' })
  disposal_epr_category: DisposalEprCategory;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  disposal_fee_per_tonne: number;

  @Column({ length: 200, default: '' })
  supplier: string;

  /** Chain-of-custody certifications held for this substrate (FSC, REACH, ...). */
  @Column({ type: 'simple-array', default: '' })
  certifications: string[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}