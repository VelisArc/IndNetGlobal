import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_control_charts_org_item', ['organization_id', 'item_name'])
@Index('IDX_quality_control_charts_sku', ['sku'])
@Entity('quality_control_charts')
export class QualityControlChart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  sku: string;

  @Column({ length: 300, default: '' })
  item_name: string;

  @Column({ length: 50, default: 'x_bar' })
  chart_type: 'x_bar' | 'r_chart' | 's_chart' | 'p_chart' | 'np_chart' | 'u_chart' | 'c_chart' | 'i_chart' | 'mr_chart' | 'custom';

  @Column({ length: 20, default: '2' })
  subgroup_size: string;

  @Column({ type: 'simple-json', default: '{}' })
  chart_parameters: Record<string, unknown>;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  center_line: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  upper_control_limit: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  lower_control_limit: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  upper_specification_limit: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  lower_specification_limit: number | null;

  @Column({ type: 'simple-json', default: '{}' })
  recent_points: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  violations: unknown[];

  @Column({ length: 50, default: 'active' })
  status: 'active' | 'archived' | 'inactive';

  @Column({ default: 0 })
  last_update_sequence: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}