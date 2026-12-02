import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const REVISION_STATUSES = [
  'draft',
  'approved',
  'released',
  'obsolete',
] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

/** Allowed operator-driven revision transitions. */
export const REVISION_TRANSITIONS: Record<RevisionStatus, RevisionStatus[]> = {
  draft: ['approved', 'obsolete'],
  approved: ['draft', 'released', 'obsolete'],
  released: ['obsolete'],
  obsolete: [],
};

export const COST_SOURCES = [
  'none',
  'manual',
  'supplier_match',
  'rate_contract',
  'catalog',
] as const;
export type CostSource = (typeof COST_SOURCES)[number];

/**
 * Immutable-in-practice version of a manufactured product. Released revisions
 * are read-only: a change requires a new revision plus an Engineering Change
 * Order, which is what makes multi-level BOM history auditable;
 */
@Entity('plm_product_revisions')
@Check(
  'CHK_plm_revision_status',
  "status IN ('draft','approved','released','obsolete')",
)
@Index('UQ_plm_revision_code', ['organization_id', 'sku', 'revision_number'], {
  unique: true,
})
@Index('IDX_plm_revision_org_status', ['organization_id', 'status'])
@Index('IDX_plm_revision_parent', ['organization_id', 'parent_revision_id'])
export class ProductRevision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 30 })
  revision_number: string;

  @Column({ length: 300 })
  product_name: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RevisionStatus;

  /** Bridge to the existing flat procurement blueprint this revision came from. */
  @Column('uuid', { nullable: true })
  blueprint_id: string | null;

  /** Set when this revision is a sub-assembly of another revision. */
  @Column('uuid', { nullable: true })
  parent_revision_id: string | null;

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  material_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  labor_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  overhead_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  total_cost: number;

  @Column({ type: 'varchar', length: 30, default: 'none' })
  cost_source: CostSource;

  @Column({ nullable: true })
  cost_computed_at: Date | null;

  @Column({ type: 'text', default: '' })
  change_summary: string;

  @Column({ nullable: true })
  released_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

