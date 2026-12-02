import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { CostSource } from './product-revision.entity';

/**
 * One line of a multi-level bill of materials. A line points either at another
 * revision (sub-assembly) or at a purchased part identified by SKU/name;
 */
@Entity('plm_bom_lines')
@Check('CHK_plm_line_quantity', 'quantity > 0')
@Check("CHK_plm_line_make_buy", "make_or_buy IN ('make','buy')")
@Index('IDX_plm_line_parent', ['organization_id', 'parent_revision_id', 'status'])
@Index('IDX_plm_line_child_revision', ['organization_id', 'child_revision_id'])
@Index('IDX_plm_line_child_sku', ['organization_id', 'child_sku'])
export class BomLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  parent_revision_id: string;

  @Column('uuid', { nullable: true })
  child_revision_id: string | null;

  @Column({ length: 120, default: '' })
  child_sku: string;

  @Column({ length: 300 })
  component_name: string;

  /** Effective consumption including scrap: quantity * (1 + scrap_pct/100). */
  @Column('decimal', { precision: 14, scale: 4, default: 1 })
  quantity: number;

  @Column({ length: 30, default: 'pcs' })
  unit: string;

  @Column('decimal', { precision: 5, scale: 2, default: 0 })
  scrap_pct: number;

  @Column({ length: 300, default: '' })
  reference_designators: string;

  @Column({ type: 'varchar', length: 10, default: 'buy' })
  make_or_buy: 'make' | 'buy';

  @Column({ default: 0 })
  position: number;

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: Date, nullable: true })
  effective_to: string | null;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  unit_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  extended_cost: number;

  @Column({ type: 'varchar', length: 30, default: 'none' })
  cost_source: CostSource;

  /** Link back to a flat procurement BOM item for supplier-match pricing. */
  @Column('uuid', { nullable: true })
  source_bom_item_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: 'active' | 'inactive';

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

