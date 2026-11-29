import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One component line of a work order, exploded from a blueprint BOM or entered
 * manually. `required_quantity` is the full quantity the work order needs;
 * `issued_quantity` grows through partial issues and may never exceed it.
 */
@Entity('production_component_issues')
@Check(
  'CHK_production_issue_quantities',
  'required_quantity > 0 AND issued_quantity >= 0 AND returned_quantity >= 0 AND issued_quantity <= required_quantity',
)
@Index('IDX_production_issue_org_wo', ['organization_id', 'work_order_id'])
@Index('IDX_production_issue_org_sku', ['organization_id', 'sku'])
export class ProductionComponentIssue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  work_order_id: string;

  @Column({ length: 80 })
  sku: string;

  @Column({ length: 300 })
  component_name: string;

  @Column({ length: 300, nullable: true })
  specification: string | null;

  @Column('decimal', { precision: 14, scale: 3 })
  required_quantity: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  issued_quantity: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  returned_quantity: number;

  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  unit_cost: number | null;

  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  total_cost: number | null;

  @Column({ length: 80, nullable: true })
  lot_number: string | null;

  @Column({ length: 120, nullable: true })
  warehouse: string | null;

  @Column({ type: 'timestamp', nullable: true })
  issued_at: Date | null;

  @Column('uuid', { nullable: true })
  issued_by: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}