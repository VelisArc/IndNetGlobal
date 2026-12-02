import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_measurements_org_timestamp', ['organization_id', 'created_at'])
@Index('IDX_quality_measurements_sku', ['sku'])
@Index('IDX_quality_measurements_feature', ['feature_name'])
@Entity('quality_measurements')
export class QualityMeasurement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  sku: string;

  @Column({ length: 300, default: '' })
  item_name: string;

  @Column({ length: 120, nullable: true })
  lot_number: string | null;

  @Column('uuid', { nullable: true })
  inspection_id: string | null;

  @Column('uuid', { nullable: true })
  ncr_id: string | null;

  @Column({ length: 100 })
  feature_name: string;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  measured_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  specification_min: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  specification_max: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 6, nullable: true })
  tolerance: number | null;

  @Column({ length: 20, default: 'within' })
  result_status: 'within' | 'outside_lower' | 'outside_upper' | 'out_of_spec' | 'inconclusive';

  @Column({ length: 20, default: 'pass' })
  disposition: 'pass' | 'fail' | 'conditional' | 'requires_review';

  @Column({ type: 'date', nullable: true })
  measurement_date: Date | null;

  @Column({ length: 100, default: 'manual' })
  measurement_method: 'manual' | 'automated' | 'visual' | 'instrument' | 'calculated';

  @Column({ length: 200, nullable: true })
  instrument_id: string | null;

  @Column({ length: 200, default: '' })
  operator_name: string;

  @Column('uuid', { nullable: true })
  operator_id: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  measurement_conditions: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}