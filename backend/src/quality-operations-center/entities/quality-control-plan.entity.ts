import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_control_plans_org', ['organization_id'])
@Index('IDX_quality_control_plans_sku', ['sku'], { unique: true })
@Entity('quality_control_plans')
export class QualityControlPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  sku: string;

  @Column({ length: 300 })
  item_name: string;

  @Column({ type: 'simple-json', default: '{}' })
  inspection_criteria: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  sampling_plan: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  test_methods: unknown[];

  @Column({ type: 'simple-json', default: '{}' })
  specification_limits: Record<string, unknown>;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0.01 })
  acceptable_quality_level: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0.001 })
  lot_size_acceptable_loss: number;

  @Column({ type: 'int', default: 2 })
  sample_size_code: number;

  @Column({ type: 'simple-json', default: '{}' })
  defect_thresholds: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  action_flags: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  consumer_verification: Record<string, unknown>;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: false })
  requires_capa: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}