import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_predictions_org', ['organization_id'])
@Index('IDX_quality_predictions_sku_status', ['sku', 'prediction_status'])
@Entity('quality_predictions')
export class QualityPrediction {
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

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  predicted_defect_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 4, default: 0 })
  confidence_score: number;

  @Column({ length: 30, default: 'pending' })
  prediction_status: 'pending' | 'processing' | 'completed' | 'failed' | 'expired';

  @Column({ type: 'simple-json', default: '{}' })
  factors: Record<string, unknown>;

  @Column({ type: 'simple-json', nullable: true })
  model_version: string | null;

  @Column({ type: Date, nullable: true })
  expires_at: Date | null;

  @Column({ type: 'text', default: '' })
  recommendations: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}