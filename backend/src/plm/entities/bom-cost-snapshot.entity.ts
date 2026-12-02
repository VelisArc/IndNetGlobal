import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Append-only cost rollup for a revision. Snapshots make cost history
 * reconstructable even after supplier prices or BOM lines change;
 */
@Entity('plm_cost_snapshots')
@Index('IDX_plm_cost_revision', ['organization_id', 'revision_id', 'created_at'])
export class BomCostSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  revision_id: string;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  material_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  labor_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  overhead_cost: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  total_cost: number;

  @Column({ default: 1 })
  unit_count: number;

  @Column({ default: 0 })
  component_count: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 30, default: 'none' })
  source: string;

  @Column({ default: 0 })
  priced_lines: number;

  @Column({ type: 'simple-json', default: '[]' })
  lines: any[];

  @Column({ length: 500, default: '' })
  note: string;

  @Column({ length: 200, default: '' })
  computed_by_name: string;

  @CreateDateColumn()
  created_at: Date;
}

