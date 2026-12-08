import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const BOM_LINE_TYPES = ['standard', 'phantom', 'alternative', 'configurable'] as const;
export type BoMLineType = (typeof BOM_LINE_TYPES)[number];

export const SUBSTITUTION_PRIORITIES = ['preferred', 'approved', 'sourcing_pool', 'any'] as const;
export type SubstitutionPriority = (typeof SUBSTITUTION_PRIORITIES)[number];

@Entity('cpm_bom_lines')
@Index('IDX_cpm_bom_lines_parent', ['parent_item_id'])
@Index('IDX_cpm_bom_lines_component', ['component_item_id'])
export class CPMBoMLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  parent_item_id: string;

  @Column({ length: 100 })
  parent_sku: string;

  @Column({ length: 300 })
  parent_name: string;

  @Column('uuid')
  component_item_id: string;

  @Column({ length: 100 })
  component_sku: string;

  @Column({ length: 300 })
  component_name: string;

  @Column({ type: 'varchar', length: 50, default: 'standard' })
  line_type: BoMLineType;

  @Column('decimal', { precision: 10, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 1 })
  unit_of_measure: number;

  @Column({ length: 50, nullable: true })
  uom_code: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  scrap_allowance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  yield_rate: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  lead_time: number;

  @Column({ length: 500, nullable: true })
  supplier_id: string | null;

  @Column({ length: 200, nullable: true })
  supplier_name: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  substitution_priority: SubstitutionPriority | null;

  @Column({ type: 'simple-json', nullable: true })
  alternative_items: string[] | null;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  fixed_cost: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  variable_cost: number;

  @Column({ length: 500, nullable: true })
  routing_operation: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  setup_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  run_minutes: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  teardown_minutes: number;

  @Column({ type: 'json', nullable: true })
  constraints: Record<string, any> | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  quality_target: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  compliance_required: number;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: false })
  is_active: boolean;

  @Column({ nullable: true })
  effective_from: Date | null;

  @Column({ nullable: true })
  effective_to: Date | null;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}